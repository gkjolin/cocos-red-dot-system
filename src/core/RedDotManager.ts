/**
 * @fileoverview 红点管理器（核心）
 * 单例，负责管理整棵红点树的 CRUD、级联计算、事件通知、批处理和持久化。
 *
 * @example
 * ```typescript
 * const mgr = RedDotManager.getInstance();
 * mgr.register('mail');
 * mgr.register('mail.inbox', { isLeaf: true });
 * mgr.setCount('mail.inbox', 3);
 * // => 触发 mail.inbox 和 mail 的 COUNT_CHANGED 事件
 * ```
 */

import { RedDotData, IRedDotData, RedDotDataOptions } from './RedDotData';
import { RedDotEventBus, RedDotEventType } from './RedDotEvent';
import { RedDotConfig } from '../config/RedDotConfig';
import { RedDotStorage } from '../storage/RedDotStorage';
import { Logger } from '../utils/Logger';
import { PerformanceMonitor } from '../utils/Performance';
import { getParentId, getAncestorIds } from '../utils/RedDotHelper';

/** 管理器初始化选项 */
export interface RedDotManagerOptions {
  storage?: RedDotStorage;
  /** 是否在初始化时从存储加载 */
  loadOnInit?: boolean;
  /** 是否在每次更新后自动保存 */
  autoSave?: boolean;
}

/**
 * 红点管理器（单例）
 */
export class RedDotManager {
  private static instance: RedDotManager;

  private readonly nodes: Map<string, RedDotData> = new Map();
  private readonly eventBus: RedDotEventBus;
  private readonly logger: Logger;
  private readonly perf: PerformanceMonitor;

  private storage: RedDotStorage | null = null;
  private autoSave = false;

  /** 批处理：当前帧待通知的 id 集合 */
  private dirtyIds: Set<string> = new Set();
  private batchTimer: ReturnType<typeof setTimeout> | null = null;

  private constructor() {
    this.eventBus = RedDotEventBus.getInstance();
    this.logger = Logger.getLogger('RedDotManager');
    this.perf = PerformanceMonitor.getInstance();
  }

  /** 获取单例 */
  public static getInstance(): RedDotManager {
    if (!RedDotManager.instance) {
      RedDotManager.instance = new RedDotManager();
    }
    return RedDotManager.instance;
  }

  // ─── 初始化 ─────────────────────────────────────────────────────────────────

  /**
   * 初始化管理器
   * @param options - 初始化选项
   */
  public init(options: RedDotManagerOptions = {}): void {
    this.storage = options.storage ?? null;
    this.autoSave = options.autoSave ?? false;

    const cfg = RedDotConfig.getInstance().get();
    if (cfg.enablePerformanceMonitoring) {
      this.perf.setEnabled(true);
      this.perf.setWarnThreshold(cfg.performanceWarnThresholdMs);
    }

    if (options.loadOnInit && this.storage) {
      this.loadFromStorage();
    }

    this.eventBus.emit(RedDotEventType.SYSTEM_READY, {});
    this.logger.info('RedDotManager initialized');
  }

  // ─── 节点注册与管理 ──────────────────────────────────────────────────────────

  /**
   * 注册一个红点节点（幂等，重复注册无副作用）
   * @param id - 节点 id（支持点分路径自动推导父节点）
   * @param options - 可选配置
   */
  public register<T = unknown>(
    id: string,
    options: RedDotDataOptions<T> = {},
  ): RedDotData<T> {
    if (this.nodes.has(id)) {
      return this.nodes.get(id) as RedDotData<T>;
    }

    const parentId = options.parentId ?? getParentId(id);
    const node = new RedDotData<T>(id, { ...options, parentId });
    this.nodes.set(id, node);

    // 自动注册父节点（若父节点不存在则递归创建，且标记为非叶子）
    if (parentId) {
      const parent = this.getOrCreateParent(parentId);
      if (!parent.childIds.includes(id)) {
        parent.childIds.push(id);
        parent.isLeaf = false;
      }
    }

    this.eventBus.emit(RedDotEventType.NODE_CREATED, { id });
    this.logger.debug('Node registered', { id, parentId });
    return node;
  }

  /**
   * 批量注册节点
   * @param registrations - 注册列表
   */
  public registerBatch(
    registrations: Array<{ id: string; options?: RedDotDataOptions }>,
  ): void {
    for (const { id, options } of registrations) {
      this.register(id, options);
    }
  }

  /**
   * 注销节点（同时从父节点移除引用）
   * @param id - 节点 id
   */
  public unregister(id: string): void {
    const node = this.nodes.get(id);
    if (!node) return;

    // 从父节点移除
    if (node.parentId) {
      const parent = this.nodes.get(node.parentId);
      if (parent) {
        parent.childIds = parent.childIds.filter((c) => c !== id);
        if (parent.childIds.length === 0) {
          parent.isLeaf = true;
        }
      }
    }

    // 递归删除子节点
    for (const childId of [...node.childIds]) {
      this.unregister(childId);
    }

    this.nodes.delete(id);
    this.eventBus.emit(RedDotEventType.NODE_DELETED, { id });
    this.logger.debug('Node unregistered', { id });
  }

  // ─── 计数操作 ────────────────────────────────────────────────────────────────

  /**
   * 设置叶子节点的计数，并级联更新所有祖先节点
   * @param id - 叶子节点 id
   * @param count - 计数（< 0 时自动置 0）
   */
  public setCount(id: string, count: number): void {
    const end = this.perf.start('setCount');
    try {
      const node = this.getOrCreate(id);
      if (!node.isLeaf) {
        this.logger.warn(
          `setCount called on non-leaf node "${id}", ignored. Use leaf nodes to set counts.`,
        );
        return;
      }
      const safeCount = Math.max(0, Math.floor(count));
      if (node.count === safeCount) return;

      const prev = node.count;
      node.count = safeCount;
      node.updatedAt = Date.now();

      this.markDirty(id, prev);
      this.cascadeUp(id);

      if (this.autoSave) this.saveToStorage();
    } finally {
      end();
    }
  }

  /**
   * 增量修改叶子节点计数
   * @param id - 叶子节点 id
   * @param delta - 增量（可为负）
   */
  public addCount(id: string, delta: number): void {
    const node = this.getOrCreate(id);
    this.setCount(id, node.count + delta);
  }

  /**
   * 清零叶子节点计数
   * @param id - 节点 id
   */
  public clearCount(id: string): void {
    this.setCount(id, 0);
  }

  /**
   * 清零某节点及其所有叶子后代的计数
   * @param id - 节点 id（可以是非叶子）
   */
  public clearTree(id: string): void {
    const node = this.nodes.get(id);
    if (!node) return;
    if (node.isLeaf) {
      this.clearCount(id);
    } else {
      for (const childId of node.childIds) {
        this.clearTree(childId);
      }
    }
  }

  /**
   * 批量设置计数（减少级联计算次数）
   * @param updates - id -> count 映射
   */
  public setBatch(updates: Record<string, number>): void {
    const end = this.perf.start('setBatch');
    try {
      const affectedAncestors = new Set<string>();

      for (const [id, count] of Object.entries(updates)) {
        const node = this.getOrCreate(id);
        if (!node.isLeaf) continue;
        const safeCount = Math.max(0, Math.floor(count));
        const prev = node.count;
        if (node.count === safeCount) continue;
        node.count = safeCount;
        node.updatedAt = Date.now();
        this.markDirty(id, prev);
        for (const ancestorId of getAncestorIds(id)) {
          affectedAncestors.add(ancestorId);
        }
      }

      // 统一重算所有受影响的祖先（自下而上）
      const sortedAncestors = [...affectedAncestors].sort(
        (a, b) => b.split('.').length - a.split('.').length,
      );
      for (const ancestorId of sortedAncestors) {
        this.recalcNode(ancestorId);
      }

      if (this.autoSave) this.saveToStorage();
    } finally {
      end();
    }
  }

  // ─── 查询 ────────────────────────────────────────────────────────────────────

  /**
   * 获取节点当前计数
   * @param id - 节点 id
   */
  public getCount(id: string): number {
    return this.nodes.get(id)?.count ?? 0;
  }

  /**
   * 判断节点是否有红点（count > 0）
   * @param id - 节点 id
   */
  public hasRedDot(id: string): boolean {
    return this.getCount(id) > 0;
  }

  /**
   * 获取节点数据（只读引用）
   * @param id - 节点 id
   */
  public getNode(id: string): Readonly<IRedDotData> | null {
    return this.nodes.get(id) ?? null;
  }

  /**
   * 获取所有节点 id 列表
   */
  public getAllNodeIds(): string[] {
    return [...this.nodes.keys()];
  }

  /**
   * 获取所有节点数据（用于持久化/调试）
   */
  public getAllNodes(): IRedDotData[] {
    return [...this.nodes.values()].map((n) => n.toJSON());
  }

  // ─── 持久化 ─────────────────────────────────────────────────────────────────

  /**
   * 手动保存到存储
   */
  public saveToStorage(): void {
    if (!this.storage) return;
    const nodes = this.getAllNodes();
    this.storage.saveTree(nodes);
    this.eventBus.emit(RedDotEventType.STORAGE_SAVED, {
      keys: nodes.map((n) => n.id),
    });
  }

  /**
   * 从存储加载并恢复树状态
   */
  public loadFromStorage(): void {
    if (!this.storage) return;
    const nodes = this.storage.loadTree();
    if (!nodes) return;

    for (const nodeData of nodes) {
      const existing = this.nodes.get(nodeData.id);
      if (existing) {
        existing.count = nodeData.count;
        existing.updatedAt = nodeData.updatedAt;
      } else {
        const restored = RedDotData.fromJSON(nodeData);
        this.nodes.set(nodeData.id, restored);
      }
    }
    this.logger.info('Loaded from storage', { count: nodes.length });
  }

  // ─── 事件订阅快捷方式 ────────────────────────────────────────────────────────

  /**
   * 订阅特定节点的计数变更事件
   * @param id - 节点 id（传 '*' 监听所有节点）
   * @param callback - 回调函数
   */
  public onCountChanged(
    id: string,
    callback: (count: number, prevCount: number) => void,
  ): () => void {
    const handler = (payload: {
      id: string;
      count: number;
      prevCount: number;
    }) => {
      if (id === '*' || payload.id === id) {
        callback(payload.count, payload.prevCount);
      }
    };
    this.eventBus.on(RedDotEventType.COUNT_CHANGED, handler);
    return () => this.eventBus.off(RedDotEventType.COUNT_CHANGED, handler);
  }

  // ─── 调试 ────────────────────────────────────────────────────────────────────

  /**
   * 以字符串形式打印整棵树（调试用）
   */
  public printTree(rootId?: string): string {
    const lines: string[] = [];
    const roots = rootId
      ? [rootId]
      : [...this.nodes.keys()].filter(
          (id) => this.nodes.get(id)?.parentId === null,
        );

    const visit = (id: string, depth: number) => {
      const node = this.nodes.get(id);
      if (!node) return;
      const indent = '  '.repeat(depth);
      lines.push(
        `${indent}${id} [count=${node.count}, leaf=${node.isLeaf}]`,
      );
      for (const childId of node.childIds) {
        visit(childId, depth + 1);
      }
    };

    for (const rootId of roots) {
      visit(rootId, 0);
    }
    return lines.join('\n');
  }

  /**
   * 重置管理器（测试用）
   */
  public reset(): void {
    this.nodes.clear();
    this.dirtyIds.clear();
    if (this.batchTimer !== null) {
      clearTimeout(this.batchTimer);
      this.batchTimer = null;
    }
  }

  // ─── 私有方法 ────────────────────────────────────────────────────────────────

  private getOrCreate(id: string): RedDotData {
    if (!this.nodes.has(id)) {
      this.register(id, { isLeaf: true });
    }
    return this.nodes.get(id)!;
  }

  private getOrCreateParent(id: string): RedDotData {
    if (!this.nodes.has(id)) {
      const parentId = getParentId(id);
      const node = new RedDotData(id, { parentId, isLeaf: false });
      this.nodes.set(id, node);
      if (parentId) {
        const grandParent = this.getOrCreateParent(parentId);
        if (!grandParent.childIds.includes(id)) {
          grandParent.childIds.push(id);
          grandParent.isLeaf = false;
        }
      }
    }
    return this.nodes.get(id)!;
  }

  /** 将 id 标记为脏，调度批量刷新通知 */
  private markDirty(id: string, prevCount: number): void {
    const node = this.nodes.get(id);
    if (!node) return;

    // 立即发事件（带 prevCount）
    this.eventBus.emit(RedDotEventType.COUNT_CHANGED, {
      id,
      count: node.count,
      prevCount,
    });

    this.dirtyIds.add(id);
    this.scheduleBatchFlush();
  }

  private scheduleBatchFlush(): void {
    if (this.batchTimer !== null) return;
    const cfg = RedDotConfig.getInstance().get();
    this.batchTimer = setTimeout(() => {
      this.batchTimer = null;
      const ids = [...this.dirtyIds];
      this.dirtyIds.clear();
      this.eventBus.emit(RedDotEventType.BATCH_FLUSH, { ids });
    }, cfg.batchWindowMs);
  }

  /** 从叶子节点向上级联重算计数 */
  private cascadeUp(leafId: string): void {
    const ancestors = getAncestorIds(leafId);
    for (const ancestorId of ancestors) {
      this.recalcNode(ancestorId);
    }
  }

  /** 重算指定节点的计数（= 所有子节点计数之和） */
  private recalcNode(id: string): void {
    const node = this.nodes.get(id);
    if (!node || node.isLeaf) return;

    const prev = node.count;
    let total = 0;
    for (const childId of node.childIds) {
      total += this.nodes.get(childId)?.count ?? 0;
    }
    node.count = total;
    node.updatedAt = Date.now();

    if (node.count !== prev) {
      this.markDirty(id, prev);
    }
  }
}

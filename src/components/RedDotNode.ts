/**
 * @fileoverview 红点 UI 显示组件
 * 负责监听 RedDotManager 的计数变更事件并自动更新 UI。
 * 在 Cocos Creator 项目中，此类继承 cc.Component；
 * 这里提供不依赖引擎的纯逻辑基类，方便单元测试和跨引擎移植。
 */

import { RedDotManager } from '../core/RedDotManager';
import { RedDotEventType } from '../core/RedDotEvent';
import { RedDotEventBus } from '../core/RedDotEvent';
import { RedDotConfig } from '../config/RedDotConfig';
import { RedDotType } from '../config/RedDotType';
import { formatCount } from '../utils/RedDotHelper';
import { Logger } from '../utils/Logger';

/** UI 驱动接口：与具体 UI 框架解耦 */
export interface IRedDotView {
  /** 设置红点可见性 */
  setVisible(visible: boolean): void;
  /** 设置显示文字 */
  setText(text: string): void;
  /** 播放进入动画 */
  playEnterAnimation?(): void;
  /** 播放离开动画 */
  playExitAnimation?(): void;
}

/** 组件配置 */
export interface RedDotNodeConfig {
  /** 绑定的红点 id */
  id: string;
  /** 红点类型（影响外观） */
  type?: RedDotType;
  /** 最大显示数字 */
  maxCount?: number;
  /** 超出后文字 */
  maxCountText?: string;
  /** 是否启用进入/离开动画 */
  enableAnimation?: boolean;
}

/**
 * 红点 UI 节点逻辑类（与引擎无关）
 *
 * @example
 * ```typescript
 * const node = new RedDotNode({ id: 'mail', enableAnimation: true });
 * node.bind(myView);
 * // 当 mail 计数变更时，myView 会自动更新
 * node.destroy(); // 卸载时清除监听
 * ```
 */
export class RedDotNode {
  private readonly config: Required<RedDotNodeConfig>;
  private view: IRedDotView | null = null;
  private unsubscribe: (() => void) | null = null;
  private readonly logger = Logger.getLogger('RedDotNode');
  private currentCount = 0;

  constructor(config: RedDotNodeConfig) {
    const globalConfig = RedDotConfig.getInstance().get();
    this.config = {
      id: config.id,
      type: config.type ?? RedDotType.NUMBER,
      maxCount:
        config.maxCount ??
        RedDotConfig.getInstance().getAppearance(config.type ?? RedDotType.NUMBER)
          .maxCount,
      maxCountText:
        config.maxCountText ??
        RedDotConfig.getInstance().getAppearance(config.type ?? RedDotType.NUMBER)
          .maxCountText,
      enableAnimation: config.enableAnimation ?? false,
    };
    void globalConfig; // suppress unused warning
  }

  /**
   * 绑定 UI 视图并开始监听
   * @param view - 实现 IRedDotView 的 UI 对象
   */
  public bind(view: IRedDotView): void {
    this.view = view;
    const mgr = RedDotManager.getInstance();

    // 立即同步当前状态
    this.currentCount = mgr.getCount(this.config.id);
    this.updateView(this.currentCount);

    // 订阅变更
    this.unsubscribe = mgr.onCountChanged(
      this.config.id,
      (count) => {
        this.currentCount = count;
        this.updateView(count);
      },
    );

    this.logger.debug('RedDotNode bound', { id: this.config.id });
  }

  /**
   * 解绑 UI 视图（卸载时调用）
   */
  public destroy(): void {
    this.unsubscribe?.();
    this.unsubscribe = null;
    this.view = null;
    this.logger.debug('RedDotNode destroyed', { id: this.config.id });
  }

  /** 当前绑定的红点 id */
  public get id(): string {
    return this.config.id;
  }

  /** 当前计数 */
  public get count(): number {
    return this.currentCount;
  }

  // ─── 私有 ────────────────────────────────────────────────────────────────────

  private updateView(count: number): void {
    if (!this.view) return;

    const visible = count > 0;
    const text = formatCount(count, this.config.maxCount, this.config.maxCountText);

    if (this.config.enableAnimation) {
      if (visible && this.currentCount === 0) {
        // 从无到有：播放进入动画
        this.view.playEnterAnimation?.();
      } else if (!visible) {
        this.view.playExitAnimation?.();
      }
    }

    this.view.setVisible(visible);
    this.view.setText(text);
  }
}

// ─── 对象池 ──────────────────────────────────────────────────────────────────

/**
 * RedDotNode 对象池，复用节点减少 GC 压力
 */
export class RedDotNodePool {
  private readonly pool: RedDotNode[] = [];
  private readonly active: Map<string, RedDotNode> = new Map();
  private readonly eventBus = RedDotEventBus.getInstance();

  /**
   * 获取或创建一个绑定指定 id 的节点
   * @param config - 节点配置
   * @param view - UI 视图
   */
  public acquire(config: RedDotNodeConfig, view: IRedDotView): RedDotNode {
    const existing = this.active.get(config.id);
    if (existing) return existing;

    const node = this.pool.pop() ?? new RedDotNode(config);
    node.bind(view);
    this.active.set(config.id, node);
    return node;
  }

  /**
   * 归还节点到对象池
   * @param id - 红点 id
   */
  public release(id: string): void {
    const node = this.active.get(id);
    if (!node) return;
    node.destroy();
    this.active.delete(id);
    this.pool.push(node);
  }

  /** 清空对象池 */
  public clear(): void {
    for (const node of this.active.values()) {
      node.destroy();
    }
    this.active.clear();
    this.pool.length = 0;
  }

  /** 事件总线引用（供测试用） */
  public get bus(): RedDotEventBus {
    return this.eventBus;
  }
}

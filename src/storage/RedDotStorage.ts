/**
 * @fileoverview 红点持久化存储
 * 负责将红点树状态序列化/反序列化到本地存储，支持版本迁移。
 */

import { IRedDotData } from '../core/RedDotData';
import { IStorageAdapter, MemoryStorageAdapter } from './StorageAdapter';
import { Logger } from '../utils/Logger';
import { safeJsonParse } from '../utils/RedDotHelper';

const TREE_KEY = 'tree';
const META_KEY = 'meta';

interface StorageMeta {
  version: number;
  savedAt: number;
}

/**
 * 红点持久化管理器
 *
 * @example
 * ```typescript
 * const storage = new RedDotStorage(new LocalStorageAdapter(), 1);
 * storage.saveTree(nodes);
 * const nodes = storage.loadTree();
 * ```
 */
export class RedDotStorage {
  private readonly adapter: IStorageAdapter;
  private readonly version: number;
  private readonly logger = Logger.getLogger('RedDotStorage');

  constructor(adapter?: IStorageAdapter, version = 1) {
    this.adapter = adapter ?? new MemoryStorageAdapter();
    this.version = version;
  }

  /**
   * 保存整棵红点树
   * @param nodes - 所有红点节点数组
   */
  public saveTree(nodes: IRedDotData[]): void {
    try {
      const meta: StorageMeta = { version: this.version, savedAt: Date.now() };
      this.adapter.setItem(META_KEY, JSON.stringify(meta));
      this.adapter.setItem(TREE_KEY, JSON.stringify(nodes));
      this.logger.debug('Tree saved', { count: nodes.length });
    } catch (err) {
      this.logger.error('Failed to save tree', err);
    }
  }

  /**
   * 加载红点树
   * @returns 节点数组，或 null（存储为空或版本不匹配）
   */
  public loadTree(): IRedDotData[] | null {
    try {
      const metaRaw = this.adapter.getItem(META_KEY);
      if (typeof metaRaw !== 'string' || metaRaw === null) return null;

      const meta = safeJsonParse<StorageMeta | null>(metaRaw as string, null);
      if (!meta || meta.version !== this.version) {
        this.logger.warn('Storage version mismatch, clearing', {
          expected: this.version,
          found: meta?.version,
        });
        this.clear();
        return null;
      }

      const treeRaw = this.adapter.getItem(TREE_KEY);
      if (typeof treeRaw !== 'string' || treeRaw === null) return null;

      const nodes = safeJsonParse<IRedDotData[] | null>(treeRaw as string, null);
      this.logger.debug('Tree loaded', { count: nodes?.length ?? 0 });
      return nodes;
    } catch (err) {
      this.logger.error('Failed to load tree', err);
      return null;
    }
  }

  /**
   * 保存单个节点
   * @param node - 节点数据
   */
  public saveNode(node: IRedDotData): void {
    try {
      this.adapter.setItem(`node_${node.id}`, JSON.stringify(node));
    } catch (err) {
      this.logger.error('Failed to save node', { id: node.id, err });
    }
  }

  /**
   * 加载单个节点
   * @param id - 节点 id
   */
  public loadNode(id: string): IRedDotData | null {
    try {
      const raw = this.adapter.getItem(`node_${id}`);
      if (typeof raw !== 'string' || raw === null) return null;
      return safeJsonParse<IRedDotData | null>(raw as string, null);
    } catch (err) {
      this.logger.error('Failed to load node', { id, err });
      return null;
    }
  }

  /**
   * 清空所有持久化数据
   */
  public clear(): void {
    try {
      this.adapter.removeItem(META_KEY);
      this.adapter.removeItem(TREE_KEY);
      this.logger.info('Storage cleared');
    } catch (err) {
      this.logger.error('Failed to clear storage', err);
    }
  }

  /** 获取存储元数据 */
  public getMeta(): StorageMeta | null {
    const metaRaw = this.adapter.getItem(META_KEY);
    if (typeof metaRaw !== 'string' || metaRaw === null) return null;
    return safeJsonParse<StorageMeta | null>(metaRaw as string, null);
  }
}

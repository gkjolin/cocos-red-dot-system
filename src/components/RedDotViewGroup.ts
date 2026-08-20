/**
 * @fileoverview 红点视图组
 * 管理一组 RedDotNode，统一监听批量刷新事件，适合列表/标签页等场景。
 */

import { RedDotNode, IRedDotView, RedDotNodeConfig } from './RedDotNode';
import { RedDotEventBus, RedDotEventType } from '../core/RedDotEvent';
import { RedDotManager } from '../core/RedDotManager';
import { Logger } from '../utils/Logger';

/** 视图组配置 */
export interface RedDotViewGroupConfig {
  /** 视图组标识（调试用） */
  name?: string;
  /** 是否懒加载（仅在可见时订阅事件） */
  lazyLoad?: boolean;
}

/** 视图组条目 */
interface GroupEntry {
  node: RedDotNode;
  view: IRedDotView;
}

/**
 * 红点视图组
 * 集中管理多个红点节点的生命周期，减少订阅/取消订阅的样板代码。
 *
 * @example
 * ```typescript
 * const group = new RedDotViewGroup({ name: 'MainTab' });
 * group.add({ id: 'mail', enableAnimation: true }, mailView);
 * group.add({ id: 'task' }, taskView);
 * group.mount();   // 开始监听
 * group.unmount(); // 停止监听（切换场景时调用）
 * ```
 */
export class RedDotViewGroup {
  private readonly entries: Map<string, GroupEntry> = new Map();
  private readonly config: Required<RedDotViewGroupConfig>;
  private readonly eventBus: RedDotEventBus;
  private readonly logger: Logger;
  private mounted = false;

  constructor(config: RedDotViewGroupConfig = {}) {
    this.config = {
      name: config.name ?? 'unnamed',
      lazyLoad: config.lazyLoad ?? false,
    };
    this.eventBus = RedDotEventBus.getInstance();
    this.logger = Logger.getLogger(`RedDotViewGroup:${this.config.name}`);
  }

  /**
   * 添加一个红点 UI 到组
   * @param nodeConfig - 节点配置
   * @param view - UI 视图实现
   */
  public add(nodeConfig: RedDotNodeConfig, view: IRedDotView): void {
    if (this.entries.has(nodeConfig.id)) {
      this.logger.warn(`Node "${nodeConfig.id}" already in group`);
      return;
    }
    const node = new RedDotNode(nodeConfig);
    this.entries.set(nodeConfig.id, { node, view });

    if (this.mounted && !this.config.lazyLoad) {
      node.bind(view);
    }
  }

  /**
   * 从组中移除一个红点 UI
   * @param id - 红点 id
   */
  public remove(id: string): void {
    const entry = this.entries.get(id);
    if (!entry) return;
    if (this.mounted) {
      entry.node.destroy();
    }
    this.entries.delete(id);
  }

  /**
   * 挂载视图组（开始订阅事件，UI 开始响应）
   */
  public mount(): void {
    if (this.mounted) return;
    this.mounted = true;

    for (const { node, view } of this.entries.values()) {
      node.bind(view);
    }

    // 监听批量刷新做额外的日志/诊断
    this.eventBus.on(RedDotEventType.BATCH_FLUSH, this.onBatchFlush);
    this.logger.info('Mounted');
  }

  /**
   * 卸载视图组（停止所有事件订阅）
   */
  public unmount(): void {
    if (!this.mounted) return;
    this.mounted = false;

    for (const { node } of this.entries.values()) {
      node.destroy();
    }
    this.eventBus.off(RedDotEventType.BATCH_FLUSH, this.onBatchFlush);
    this.logger.info('Unmounted');
  }

  /**
   * 销毁视图组（清空所有条目）
   */
  public destroy(): void {
    this.unmount();
    this.entries.clear();
  }

  /**
   * 强制刷新所有节点（场景切换后重新同步）
   */
  public forceRefresh(): void {
    const mgr = RedDotManager.getInstance();
    for (const { node, view } of this.entries.values()) {
      const count = mgr.getCount(node.id);
      view.setVisible(count > 0);
      view.setText(count > 0 ? String(count) : '');
    }
  }

  /** 组内节点数量 */
  public get size(): number {
    return this.entries.size;
  }

  // ─── 私有 ────────────────────────────────────────────────────────────────────

  private readonly onBatchFlush = (payload: { ids: string[] }) => {
    const ours = payload.ids.filter((id) => this.entries.has(id));
    if (ours.length > 0) {
      this.logger.debug('Batch flush affected nodes', { ids: ours });
    }
  };
}

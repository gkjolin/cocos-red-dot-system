/**
 * @fileoverview 红点事件系统
 * 轻量级类型安全的发布-订阅实现，无外部依赖。
 */

/** 事件类型枚举 */
export enum RedDotEventType {
  /** 节点计数变更 */
  COUNT_CHANGED = 'count_changed',
  /** 节点创建 */
  NODE_CREATED = 'node_created',
  /** 节点删除 */
  NODE_DELETED = 'node_deleted',
  /** 批量刷新完成 */
  BATCH_FLUSH = 'batch_flush',
  /** 持久化完成 */
  STORAGE_SAVED = 'storage_saved',
  /** 同步完成 */
  SYNC_COMPLETED = 'sync_completed',
  /** 同步失败 */
  SYNC_FAILED = 'sync_failed',
  /** 系统初始化完成 */
  SYSTEM_READY = 'system_ready',
}

/** 事件载荷类型映射 */
export interface RedDotEventPayloadMap {
  [RedDotEventType.COUNT_CHANGED]: { id: string; count: number; prevCount: number };
  [RedDotEventType.NODE_CREATED]: { id: string };
  [RedDotEventType.NODE_DELETED]: { id: string };
  [RedDotEventType.BATCH_FLUSH]: { ids: string[] };
  [RedDotEventType.STORAGE_SAVED]: { keys: string[] };
  [RedDotEventType.SYNC_COMPLETED]: { updated: number };
  [RedDotEventType.SYNC_FAILED]: { error: string };
  [RedDotEventType.SYSTEM_READY]: Record<string, never>;
}

/** 事件处理函数类型 */
export type RedDotEventHandler<E extends RedDotEventType> = (
  payload: RedDotEventPayloadMap[E],
) => void;

/** 通用处理函数类型（用于弱引用存储） */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyHandler = (payload: any) => void;

/**
 * 类型安全的红点事件总线（单例）
 *
 * @example
 * ```typescript
 * const bus = RedDotEventBus.getInstance();
 *
 * // 订阅
 * bus.on(RedDotEventType.COUNT_CHANGED, ({ id, count }) => {
 *   console.log(`${id} count = ${count}`);
 * });
 *
 * // 发布
 * bus.emit(RedDotEventType.COUNT_CHANGED, { id: 'mail', count: 3, prevCount: 0 });
 *
 * // 取消订阅
 * bus.off(RedDotEventType.COUNT_CHANGED, handler);
 * ```
 */
export class RedDotEventBus {
  private static instance: RedDotEventBus;
  private listeners: Map<string, Set<AnyHandler>> = new Map();

  private constructor() {}

  public static getInstance(): RedDotEventBus {
    if (!RedDotEventBus.instance) {
      RedDotEventBus.instance = new RedDotEventBus();
    }
    return RedDotEventBus.instance;
  }

  /**
   * 订阅事件
   * @param event - 事件类型
   * @param handler - 处理函数
   */
  public on<E extends RedDotEventType>(
    event: E,
    handler: RedDotEventHandler<E>,
  ): void {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, new Set());
    }
    this.listeners.get(event)!.add(handler as AnyHandler);
  }

  /**
   * 订阅一次性事件（触发后自动取消）
   * @param event - 事件类型
   * @param handler - 处理函数
   */
  public once<E extends RedDotEventType>(
    event: E,
    handler: RedDotEventHandler<E>,
  ): void {
    const wrapper: RedDotEventHandler<E> = (payload) => {
      handler(payload);
      this.off(event, wrapper);
    };
    this.on(event, wrapper);
  }

  /**
   * 取消订阅
   * @param event - 事件类型
   * @param handler - 处理函数（不传则清除该事件所有监听）
   */
  public off<E extends RedDotEventType>(
    event: E,
    handler?: RedDotEventHandler<E>,
  ): void {
    if (!handler) {
      this.listeners.delete(event);
      return;
    }
    this.listeners.get(event)?.delete(handler as AnyHandler);
  }

  /**
   * 发布事件
   * @param event - 事件类型
   * @param payload - 事件载荷
   */
  public emit<E extends RedDotEventType>(
    event: E,
    payload: RedDotEventPayloadMap[E],
  ): void {
    const handlers = this.listeners.get(event);
    if (!handlers) return;
    // 拷贝 Set 防止迭代中修改
    for (const handler of [...handlers]) {
      try {
        handler(payload);
      } catch (err) {
        console.error(`[RedDotEventBus] Handler error for event "${event}":`, err);
      }
    }
  }

  /**
   * 清除所有监听器（测试用）
   */
  public clear(): void {
    this.listeners.clear();
  }

  /** 获取某事件的监听器数量 */
  public listenerCount(event: RedDotEventType): number {
    return this.listeners.get(event)?.size ?? 0;
  }
}

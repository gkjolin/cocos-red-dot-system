/**
 * @fileoverview 离线操作队列
 * 网络不可用时缓存操作，网络恢复后按序重放。
 */

import { Logger } from '../utils/Logger';

/** 队列中的操作类型 */
export enum SyncOpType {
  UPDATE = 'update',
  DELETE = 'delete',
  BATCH = 'batch',
}

/** 单个同步操作 */
export interface SyncOperation {
  id: string;
  type: SyncOpType;
  payload: unknown;
  createdAt: number;
  retryCount: number;
}

/**
 * 离线同步队列
 *
 * @example
 * ```typescript
 * const queue = new SyncQueue(5);
 * queue.enqueue({ type: SyncOpType.UPDATE, payload: { id: 'mail', count: 3 } });
 * const ops = queue.drain();
 * ```
 */
export class SyncQueue {
  private queue: SyncOperation[] = [];
  private readonly maxRetries: number;
  private readonly logger = Logger.getLogger('SyncQueue');

  constructor(maxRetries = 3) {
    this.maxRetries = maxRetries;
  }

  /**
   * 入队操作
   * @param op - 不含 id/createdAt/retryCount 的操作数据
   */
  public enqueue(op: Pick<SyncOperation, 'type' | 'payload'>): void {
    const operation: SyncOperation = {
      id: `${Date.now()}_${Math.random().toString(36).slice(2)}`,
      type: op.type,
      payload: op.payload,
      createdAt: Date.now(),
      retryCount: 0,
    };
    this.queue.push(operation);
    this.logger.debug('Enqueued operation', { type: op.type });
  }

  /**
   * 取出所有待处理操作（清空队列）
   */
  public drain(): SyncOperation[] {
    const ops = [...this.queue];
    this.queue = [];
    return ops;
  }

  /**
   * 将失败的操作重新入队（超出重试次数则丢弃）
   * @param op - 失败的操作
   */
  public requeue(op: SyncOperation): void {
    if (op.retryCount >= this.maxRetries) {
      this.logger.warn('Operation exceeded max retries, discarding', {
        id: op.id,
        retryCount: op.retryCount,
      });
      return;
    }
    this.queue.unshift({ ...op, retryCount: op.retryCount + 1 });
  }

  /** 队列长度 */
  public get size(): number {
    return this.queue.length;
  }

  /** 是否为空 */
  public get isEmpty(): boolean {
    return this.queue.length === 0;
  }

  /** 清空队列 */
  public clear(): void {
    this.queue = [];
  }

  /** 序列化（用于持久化） */
  public serialize(): string {
    return JSON.stringify(this.queue);
  }

  /** 从序列化字符串恢复 */
  public deserialize(str: string): void {
    try {
      this.queue = JSON.parse(str) as SyncOperation[];
    } catch {
      this.logger.error('Failed to deserialize SyncQueue');
    }
  }
}

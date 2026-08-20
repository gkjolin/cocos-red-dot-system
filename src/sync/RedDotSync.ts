/**
 * @fileoverview 红点网络同步模块
 * 负责与服务器同步红点状态，处理离线队列、冲突解决和增量更新。
 */

import { IRedDotData } from '../core/RedDotData';
import { RedDotEventBus, RedDotEventType } from '../core/RedDotEvent';
import { SyncQueue, SyncOpType } from './SyncQueue';
import { Logger } from '../utils/Logger';

/** HTTP 请求适配器（注入依赖，方便替换为 XMLHttpRequest / fetch / 自定义网络层） */
export interface HttpAdapter {
  get(url: string): Promise<unknown>;
  post(url: string, body: unknown): Promise<unknown>;
}

/** 服务器端红点数据结构（精简版，仅传输必要字段） */
export interface ServerRedDotPayload {
  id: string;
  count: number;
  updatedAt: number;
}

/** 同步配置 */
export interface RedDotSyncConfig {
  /** 同步接口基地址 */
  baseUrl: string;
  /** 轮询间隔（ms），0 表示关闭轮询 */
  pollIntervalMs: number;
  /** 请求超时（ms） */
  timeoutMs: number;
}

/**
 * 红点同步管理器
 *
 * @example
 * ```typescript
 * const sync = new RedDotSync(httpAdapter, { baseUrl: '/api/reddot', pollIntervalMs: 30000, timeoutMs: 5000 });
 * sync.start();
 * sync.pushUpdate({ id: 'mail', count: 5, updatedAt: Date.now() });
 * ```
 */
export class RedDotSync {
  private readonly http: HttpAdapter;
  private readonly config: RedDotSyncConfig;
  private readonly queue: SyncQueue;
  private readonly eventBus: RedDotEventBus;
  private readonly logger = Logger.getLogger('RedDotSync');

  private pollTimer: ReturnType<typeof setInterval> | null = null;
  private online = true;
  private syncing = false;

  constructor(
    http: HttpAdapter,
    config: RedDotSyncConfig,
    queue?: SyncQueue,
  ) {
    this.http = http;
    this.config = config;
    this.queue = queue ?? new SyncQueue();
    this.eventBus = RedDotEventBus.getInstance();
  }

  /** 启动同步（开始轮询 + 监听网络事件） */
  public start(): void {
    if (this.config.pollIntervalMs > 0) {
      this.pollTimer = setInterval(
        () => this.poll(),
        this.config.pollIntervalMs,
      );
    }
    this.logger.info('RedDotSync started', { config: this.config });
  }

  /** 停止同步 */
  public stop(): void {
    if (this.pollTimer !== null) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
    this.logger.info('RedDotSync stopped');
  }

  /**
   * 推送本地更新到服务器（若离线则入队）
   * @param payload - 要推送的数据
   */
  public pushUpdate(payload: ServerRedDotPayload): void {
    if (!this.online) {
      this.queue.enqueue({ type: SyncOpType.UPDATE, payload });
      this.logger.info('Offline: update queued', { id: payload.id });
      return;
    }
    void this.sendUpdate(payload);
  }

  /**
   * 批量推送更新
   * @param payloads - 批量数据
   */
  public pushBatch(payloads: ServerRedDotPayload[]): void {
    if (!this.online) {
      this.queue.enqueue({ type: SyncOpType.BATCH, payload: payloads });
      return;
    }
    void this.sendBatch(payloads);
  }

  /**
   * 主动拉取服务器全量数据
   * @returns 服务器节点列表，或 null（失败）
   */
  public async fetchAll(): Promise<ServerRedDotPayload[] | null> {
    try {
      const data = await this.http.get(`${this.config.baseUrl}/all`);
      return data as ServerRedDotPayload[];
    } catch (err) {
      this.logger.error('fetchAll failed', err);
      return null;
    }
  }

  /**
   * 增量拉取（自 lastUpdatedAt 以来的变更）
   * @param since - 上次同步时间戳（ms）
   */
  public async fetchDelta(since: number): Promise<ServerRedDotPayload[]> {
    try {
      const data = await this.http.get(
        `${this.config.baseUrl}/delta?since=${since}`,
      );
      return data as ServerRedDotPayload[];
    } catch (err) {
      this.logger.error('fetchDelta failed', err);
      return [];
    }
  }

  /**
   * 冲突解决策略：以服务器时间戳为准（last-write-wins）
   * @param local - 本地节点
   * @param server - 服务器数据
   */
  public resolveConflict(
    local: IRedDotData,
    server: ServerRedDotPayload,
  ): { count: number; updatedAt: number } {
    if (server.updatedAt >= local.updatedAt) {
      return { count: server.count, updatedAt: server.updatedAt };
    }
    return { count: local.count, updatedAt: local.updatedAt };
  }

  /** 标记网络状态变更（外部调用） */
  public setOnline(online: boolean): void {
    const wasOffline = !this.online;
    this.online = online;
    if (online && wasOffline && !this.queue.isEmpty) {
      void this.flushQueue();
    }
  }

  // ─── 私有方法 ────────────────────────────────────────────────────────────────

  private async poll(): Promise<void> {
    if (this.syncing) return;
    this.syncing = true;
    try {
      const data = await this.fetchAll();
      if (data) {
        this.eventBus.emit(RedDotEventType.SYNC_COMPLETED, {
          updated: data.length,
        });
      }
    } finally {
      this.syncing = false;
    }
  }

  private async sendUpdate(payload: ServerRedDotPayload): Promise<void> {
    try {
      await this.http.post(`${this.config.baseUrl}/update`, payload);
      this.logger.debug('Update pushed', { id: payload.id });
    } catch (err) {
      this.logger.error('sendUpdate failed', err);
      this.queue.enqueue({ type: SyncOpType.UPDATE, payload });
      this.eventBus.emit(RedDotEventType.SYNC_FAILED, {
        error: String(err),
      });
    }
  }

  private async sendBatch(payloads: ServerRedDotPayload[]): Promise<void> {
    try {
      await this.http.post(`${this.config.baseUrl}/batch`, { items: payloads });
    } catch (err) {
      this.logger.error('sendBatch failed', err);
      this.queue.enqueue({ type: SyncOpType.BATCH, payload: payloads });
    }
  }

  private async flushQueue(): Promise<void> {
    const ops = this.queue.drain();
    this.logger.info('Flushing offline queue', { count: ops.length });
    for (const op of ops) {
      try {
        if (op.type === SyncOpType.UPDATE) {
          await this.sendUpdate(op.payload as ServerRedDotPayload);
        } else if (op.type === SyncOpType.BATCH) {
          await this.sendBatch(op.payload as ServerRedDotPayload[]);
        }
      } catch {
        this.queue.requeue(op);
      }
    }
  }
}

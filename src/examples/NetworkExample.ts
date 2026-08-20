/**
 * @fileoverview 网络同步示例
 * 演示 RedDotSync 与离线队列的使用。
 */

import { RedDotManager } from '../core/RedDotManager';
import { RedDotEventBus, RedDotEventType } from '../core/RedDotEvent';
import { RedDotSync, HttpAdapter, ServerRedDotPayload } from '../sync/RedDotSync';
import { SyncQueue } from '../sync/SyncQueue';
import { Logger, LogLevel } from '../utils/Logger';

// ─── 模拟 HTTP 适配器 ─────────────────────────────────────────────────────────

class MockHttpAdapter implements HttpAdapter {
  public calls: Array<{ method: string; url: string; body?: unknown }> = [];
  public shouldFail = false;

  async get(url: string): Promise<unknown> {
    this.calls.push({ method: 'GET', url });
    if (this.shouldFail) throw new Error('Network error');
    return [
      { id: 'mail.inbox', count: 8, updatedAt: Date.now() },
      { id: 'task.daily', count: 1, updatedAt: Date.now() },
    ] as ServerRedDotPayload[];
  }

  async post(url: string, body: unknown): Promise<unknown> {
    this.calls.push({ method: 'POST', url, body });
    if (this.shouldFail) throw new Error('Network error');
    return { ok: true };
  }
}

// ─── 网络示例 ─────────────────────────────────────────────────────────────────

export async function runNetworkExample(): Promise<void> {
  Logger.setLevel(LogLevel.INFO);
  console.log('\n=== Network Sync Example ===\n');

  const mgr = RedDotManager.getInstance();
  const bus = RedDotEventBus.getInstance();
  const http = new MockHttpAdapter();
  const queue = new SyncQueue(3);

  mgr.init();
  mgr.register('mail.inbox', { isLeaf: true });
  mgr.register('task.daily', { isLeaf: true });

  // 1. 正常在线同步
  const sync = new RedDotSync(http, {
    baseUrl: 'https://example.com/api/reddot',
    pollIntervalMs: 0, // 关闭轮询，手动触发
    timeoutMs: 5000,
  }, queue);

  bus.on(RedDotEventType.SYNC_COMPLETED, ({ updated }) => {
    console.log(`[Event] Sync completed, updated=${updated}`);
  });

  bus.on(RedDotEventType.SYNC_FAILED, ({ error }) => {
    console.log(`[Event] Sync failed: ${error}`);
  });

  console.log('--- Online push ---');
  sync.setOnline(true);
  sync.pushUpdate({ id: 'mail.inbox', count: 3, updatedAt: Date.now() });
  await new Promise((r) => setTimeout(r, 10)); // 等待异步
  console.log('HTTP calls:', http.calls.map((c) => `${c.method} ${c.url}`));

  // 2. 离线模式：操作入队
  console.log('\n--- Offline queue ---');
  http.calls = [];
  sync.setOnline(false);
  sync.pushUpdate({ id: 'mail.inbox', count: 5, updatedAt: Date.now() });
  sync.pushUpdate({ id: 'task.daily', count: 2, updatedAt: Date.now() });
  console.log('Queue size (offline):', queue.size); // 2

  // 3. 恢复在线，自动刷新队列
  console.log('\n--- Back online, flush queue ---');
  http.calls = [];
  sync.setOnline(true);
  await new Promise((r) => setTimeout(r, 20)); // 等待队列刷新
  console.log('HTTP calls after reconnect:', http.calls.length); // 2
  console.log('Queue size (after flush):', queue.size); // 0

  // 4. 拉取服务器数据
  console.log('\n--- Fetch all ---');
  const serverData = await sync.fetchAll();
  console.log('Server data:', serverData?.map((d) => `${d.id}=${d.count}`));

  // 5. 冲突解决
  console.log('\n--- Conflict resolution ---');
  const localNode = mgr.getNode('mail.inbox')!;
  const serverPayload: ServerRedDotPayload = {
    id: 'mail.inbox',
    count: 10,
    updatedAt: Date.now() + 1000, // 服务器更新更新
  };
  const resolved = sync.resolveConflict(
    { ...localNode },
    serverPayload,
  );
  console.log('Resolved count (server wins):', resolved.count); // 10

  // 6. 失败重试
  console.log('\n--- Failure & retry ---');
  http.shouldFail = true;
  http.calls = [];
  sync.setOnline(true);
  sync.pushUpdate({ id: 'mail.inbox', count: 1, updatedAt: Date.now() });
  await new Promise((r) => setTimeout(r, 20));
  console.log('Queue size after failure:', queue.size); // 1

  // 清理
  sync.stop();
  mgr.reset();
  bus.clear();
  console.log('\nNetwork example done.');
}

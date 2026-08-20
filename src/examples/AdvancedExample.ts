/**
 * @fileoverview 进阶使用示例
 * 演示批量操作、对象池、视图组、持久化和性能监控。
 */

import { RedDotManager } from '../core/RedDotManager';
import { RedDotConfig } from '../config/RedDotConfig';
import { RedDotStorage } from '../storage/RedDotStorage';
import { MemoryStorageAdapter } from '../storage/StorageAdapter';
import { RedDotNode, RedDotNodePool, IRedDotView } from '../components/RedDotNode';
import { RedDotViewGroup } from '../components/RedDotViewGroup';
import { PerformanceMonitor } from '../utils/Performance';
import { Logger, LogLevel } from '../utils/Logger';

// ─── 模拟 UI 视图 ─────────────────────────────────────────────────────────────

class MockView implements IRedDotView {
  public visible = false;
  public text = '';

  constructor(public readonly label: string) {}

  setVisible(visible: boolean): void {
    this.visible = visible;
  }

  setText(text: string): void {
    this.text = text;
  }

  playEnterAnimation(): void {
    console.log(`  [Animation] ${this.label} enter`);
  }

  playExitAnimation(): void {
    console.log(`  [Animation] ${this.label} exit`);
  }
}

// ─── 进阶示例 ─────────────────────────────────────────────────────────────────

export function runAdvancedExample(): void {
  Logger.setLevel(LogLevel.INFO);

  // 1. 全局配置
  RedDotConfig.getInstance().update({
    debug: true,
    debounceMs: 50,
    batchWindowMs: 16,
    enablePerformanceMonitoring: true,
    performanceWarnThresholdMs: 5,
  });

  // 2. 存储
  const storage = new RedDotStorage(new MemoryStorageAdapter(), 1);
  const mgr = RedDotManager.getInstance();
  mgr.init({ storage, loadOnInit: false, autoSave: true });

  // 3. 注册树
  mgr.registerBatch([
    { id: 'shop' },
    { id: 'shop.new_items', options: { isLeaf: true } },
    { id: 'shop.discount', options: { isLeaf: true } },
    { id: 'activity' },
    { id: 'activity.event', options: { isLeaf: true } },
    { id: 'activity.seasonal', options: { isLeaf: true } },
  ]);

  // 4. 批量设置
  console.log('\n--- Batch set ---');
  mgr.setBatch({
    'shop.new_items': 10,
    'shop.discount': 5,
    'activity.event': 2,
  });
  console.log('shop:', mgr.getCount('shop'));         // 15
  console.log('activity:', mgr.getCount('activity')); // 2

  // 5. 视图组
  console.log('\n--- ViewGroup ---');
  const shopView = new MockView('shop');
  const activityView = new MockView('activity');

  const group = new RedDotViewGroup({ name: 'MainTab' });
  group.add({ id: 'shop' }, shopView);
  group.add({ id: 'activity', enableAnimation: true }, activityView);
  group.mount();

  console.log('shop view visible:', shopView.visible);       // true
  console.log('activity view visible:', activityView.visible); // true

  // 6. 对象池
  console.log('\n--- NodePool ---');
  const pool = new RedDotNodePool();
  const mailView = new MockView('mail');

  mgr.register('mail', {});
  mgr.register('mail.inbox', { isLeaf: true });
  mgr.setCount('mail.inbox', 7);

  pool.acquire({ id: 'mail' }, mailView);
  console.log('mail view visible (pool):', mailView.visible); // true
  console.log('mail view text:', mailView.text);              // "7"

  pool.release('mail');

  // 7. 持久化
  console.log('\n--- Persistence ---');
  mgr.saveToStorage();
  const loaded = storage.loadTree();
  console.log('Saved nodes:', loaded?.length ?? 0);

  // 8. 性能报告
  console.log('\n--- Performance ---');
  const perf = PerformanceMonitor.getInstance();
  const stats = perf.getAllStats();
  stats.forEach((s) => {
    console.log(
      `  ${s.name}: count=${s.count}, avg=${s.avgMs.toFixed(2)}ms, p95=${s.p95Ms.toFixed(2)}ms`,
    );
  });

  // 9. 清空
  group.destroy();
  pool.clear();
  mgr.reset();

  console.log('\nAdvanced example done.');
}

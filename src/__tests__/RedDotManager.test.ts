import { RedDotManager } from '../core/RedDotManager';
import { RedDotEventBus, RedDotEventType } from '../core/RedDotEvent';

describe('RedDotManager', () => {
  let mgr: RedDotManager;
  let bus: RedDotEventBus;

  beforeEach(() => {
    mgr = RedDotManager.getInstance();
    mgr.reset();
    bus = RedDotEventBus.getInstance();
    bus.clear();
    mgr.init();
  });

  afterEach(() => {
    mgr.reset();
    bus.clear();
  });

  // ─── 注册 ─────────────────────────────────────────────────────────────────

  test('register creates leaf node', () => {
    mgr.register('mail.inbox', { isLeaf: true });
    const node = mgr.getNode('mail.inbox');
    expect(node).not.toBeNull();
    expect(node!.isLeaf).toBe(true);
  });

  test('register auto-creates parent', () => {
    mgr.register('mail.inbox', { isLeaf: true });
    expect(mgr.getNode('mail')).not.toBeNull();
    expect(mgr.getNode('mail')!.isLeaf).toBe(false);
  });

  test('register is idempotent', () => {
    mgr.register('mail');
    mgr.register('mail');
    expect(mgr.getAllNodeIds().filter((id) => id === 'mail')).toHaveLength(1);
  });

  // ─── 计数操作 ─────────────────────────────────────────────────────────────

  test('setCount updates leaf count', () => {
    mgr.register('mail.inbox', { isLeaf: true });
    mgr.setCount('mail.inbox', 5);
    expect(mgr.getCount('mail.inbox')).toBe(5);
  });

  test('setCount cascades to parent', () => {
    mgr.register('mail');
    mgr.register('mail.inbox', { isLeaf: true });
    mgr.register('mail.sent', { isLeaf: true });
    mgr.setCount('mail.inbox', 3);
    mgr.setCount('mail.sent', 2);
    expect(mgr.getCount('mail')).toBe(5);
  });

  test('setCount clamps negative to 0', () => {
    mgr.register('x', { isLeaf: true });
    mgr.setCount('x', -10);
    expect(mgr.getCount('x')).toBe(0);
  });

  test('setCount ignores duplicate value', () => {
    mgr.register('x', { isLeaf: true });
    mgr.setCount('x', 3);
    const events: number[] = [];
    bus.on(RedDotEventType.COUNT_CHANGED, ({ count }) => events.push(count));
    mgr.setCount('x', 3); // same value, no event
    expect(events).toHaveLength(0);
  });

  test('addCount increments correctly', () => {
    mgr.register('x', { isLeaf: true });
    mgr.setCount('x', 3);
    mgr.addCount('x', 2);
    expect(mgr.getCount('x')).toBe(5);
  });

  test('clearCount resets to 0', () => {
    mgr.register('x', { isLeaf: true });
    mgr.setCount('x', 7);
    mgr.clearCount('x');
    expect(mgr.getCount('x')).toBe(0);
  });

  test('clearTree clears all leaves under node', () => {
    mgr.register('task');
    mgr.register('task.daily', { isLeaf: true });
    mgr.register('task.weekly', { isLeaf: true });
    mgr.setCount('task.daily', 3);
    mgr.setCount('task.weekly', 2);
    mgr.clearTree('task');
    expect(mgr.getCount('task')).toBe(0);
    expect(mgr.getCount('task.daily')).toBe(0);
    expect(mgr.getCount('task.weekly')).toBe(0);
  });

  test('setBatch updates multiple nodes', () => {
    mgr.register('shop');
    mgr.register('shop.a', { isLeaf: true });
    mgr.register('shop.b', { isLeaf: true });
    mgr.setBatch({ 'shop.a': 4, 'shop.b': 6 });
    expect(mgr.getCount('shop')).toBe(10);
  });

  // ─── 查询 ─────────────────────────────────────────────────────────────────

  test('hasRedDot returns true when count > 0', () => {
    mgr.register('x', { isLeaf: true });
    mgr.setCount('x', 1);
    expect(mgr.hasRedDot('x')).toBe(true);
  });

  test('hasRedDot returns false when count = 0', () => {
    mgr.register('x', { isLeaf: true });
    expect(mgr.hasRedDot('x')).toBe(false);
  });

  // ─── 事件 ─────────────────────────────────────────────────────────────────

  test('onCountChanged fires callback', () => {
    mgr.register('y', { isLeaf: true });
    const counts: number[] = [];
    const unsub = mgr.onCountChanged('y', (count) => counts.push(count));
    mgr.setCount('y', 5);
    mgr.setCount('y', 0);
    unsub();
    mgr.setCount('y', 99); // should not fire after unsub
    expect(counts).toEqual([5, 0]);
  });

  // ─── 注销 ─────────────────────────────────────────────────────────────────

  test('unregister removes node and updates parent', () => {
    mgr.register('mail');
    mgr.register('mail.inbox', { isLeaf: true });
    mgr.unregister('mail.inbox');
    expect(mgr.getNode('mail.inbox')).toBeNull();
    expect(mgr.getNode('mail')!.childIds).not.toContain('mail.inbox');
  });

  // ─── setCount on non-leaf ─────────────────────────────────────────────────

  test('setCount on non-leaf is ignored with warning', () => {
    mgr.register('mail');
    mgr.register('mail.inbox', { isLeaf: true });
    const consoleSpy = jest.spyOn(console, 'warn').mockImplementation(() => {});
    mgr.setCount('mail', 99);
    expect(mgr.getCount('mail')).toBe(0);
    consoleSpy.mockRestore();
  });
});

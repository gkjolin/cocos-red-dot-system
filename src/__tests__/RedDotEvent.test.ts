import { RedDotEventBus, RedDotEventType } from '../core/RedDotEvent';

describe('RedDotEventBus', () => {
  let bus: RedDotEventBus;

  beforeEach(() => {
    bus = RedDotEventBus.getInstance();
    bus.clear();
  });

  test('on/emit delivers payload', () => {
    const received: { id: string; count: number; prevCount: number }[] = [];
    bus.on(RedDotEventType.COUNT_CHANGED, (p) => received.push(p));
    bus.emit(RedDotEventType.COUNT_CHANGED, { id: 'mail', count: 3, prevCount: 0 });
    expect(received).toHaveLength(1);
    expect(received[0].count).toBe(3);
  });

  test('once fires only once', () => {
    let calls = 0;
    bus.once(RedDotEventType.NODE_CREATED, () => { calls++; });
    bus.emit(RedDotEventType.NODE_CREATED, { id: 'x' });
    bus.emit(RedDotEventType.NODE_CREATED, { id: 'x' });
    expect(calls).toBe(1);
  });

  test('off removes handler', () => {
    let calls = 0;
    const handler = () => { calls++; };
    bus.on(RedDotEventType.NODE_DELETED, handler);
    bus.off(RedDotEventType.NODE_DELETED, handler);
    bus.emit(RedDotEventType.NODE_DELETED, { id: 'x' });
    expect(calls).toBe(0);
  });

  test('off without handler clears all', () => {
    bus.on(RedDotEventType.NODE_DELETED, () => {});
    bus.on(RedDotEventType.NODE_DELETED, () => {});
    bus.off(RedDotEventType.NODE_DELETED);
    expect(bus.listenerCount(RedDotEventType.NODE_DELETED)).toBe(0);
  });

  test('handler error does not stop other handlers', () => {
    let second = false;
    bus.on(RedDotEventType.NODE_CREATED, () => { throw new Error('oops'); });
    bus.on(RedDotEventType.NODE_CREATED, () => { second = true; });
    expect(() => bus.emit(RedDotEventType.NODE_CREATED, { id: 'y' })).not.toThrow();
    expect(second).toBe(true);
  });
});

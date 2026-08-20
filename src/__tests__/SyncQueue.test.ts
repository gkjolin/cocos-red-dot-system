import { SyncQueue, SyncOpType } from '../sync/SyncQueue';

describe('SyncQueue', () => {
  let queue: SyncQueue;

  beforeEach(() => {
    queue = new SyncQueue(3);
  });

  test('enqueue increases size', () => {
    queue.enqueue({ type: SyncOpType.UPDATE, payload: { id: 'x', count: 1 } });
    expect(queue.size).toBe(1);
    expect(queue.isEmpty).toBe(false);
  });

  test('drain returns all ops and clears queue', () => {
    queue.enqueue({ type: SyncOpType.UPDATE, payload: {} });
    queue.enqueue({ type: SyncOpType.UPDATE, payload: {} });
    const ops = queue.drain();
    expect(ops).toHaveLength(2);
    expect(queue.size).toBe(0);
    expect(queue.isEmpty).toBe(true);
  });

  test('requeue puts op back at front', () => {
    queue.enqueue({ type: SyncOpType.UPDATE, payload: { id: 'original' } });
    const [op] = queue.drain();
    queue.enqueue({ type: SyncOpType.UPDATE, payload: { id: 'newer' } });
    queue.requeue(op);
    const ops = queue.drain();
    expect(ops[0].payload).toEqual(op.payload); // retried op first
    expect(ops[0].retryCount).toBe(1);
  });

  test('requeue discards op after max retries', () => {
    queue.enqueue({ type: SyncOpType.UPDATE, payload: {} });
    let [op] = queue.drain();
    // Exhaust retries
    for (let i = 0; i < 3; i++) {
      queue.requeue(op);
      [op] = queue.drain();
    }
    queue.requeue(op); // 4th retry should be discarded
    expect(queue.size).toBe(0);
  });

  test('serialize / deserialize round-trip', () => {
    queue.enqueue({ type: SyncOpType.UPDATE, payload: { id: 'mail', count: 3 } });
    const str = queue.serialize();
    const q2 = new SyncQueue(3);
    q2.deserialize(str);
    expect(q2.size).toBe(1);
    const [op] = q2.drain();
    expect((op.payload as { id: string }).id).toBe('mail');
  });
});

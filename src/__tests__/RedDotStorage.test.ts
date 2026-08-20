import { RedDotStorage } from '../storage/RedDotStorage';
import { MemoryStorageAdapter } from '../storage/StorageAdapter';
import { RedDotData } from '../core/RedDotData';

describe('RedDotStorage', () => {
  let storage: RedDotStorage;

  beforeEach(() => {
    storage = new RedDotStorage(new MemoryStorageAdapter(), 1);
  });

  test('saveTree and loadTree round-trip', () => {
    const nodes = [
      new RedDotData('mail', { count: 3 }).toJSON(),
      new RedDotData('mail.inbox', { count: 3, isLeaf: true }).toJSON(),
    ];
    storage.saveTree(nodes);
    const loaded = storage.loadTree();
    expect(loaded).toHaveLength(2);
    expect(loaded![0].id).toBe('mail');
    expect(loaded![1].count).toBe(3);
  });

  test('loadTree returns null when empty', () => {
    expect(storage.loadTree()).toBeNull();
  });

  test('loadTree returns null on version mismatch', () => {
    const v1Storage = new RedDotStorage(new MemoryStorageAdapter(), 1);
    v1Storage.saveTree([new RedDotData('x').toJSON()]);
    // Simulate old stored data with newer storage (version mismatch)
    const adapter = new MemoryStorageAdapter();
    const v1 = new RedDotStorage(adapter, 1);
    v1.saveTree([new RedDotData('x').toJSON()]);
    const v2 = new RedDotStorage(adapter, 2);
    expect(v2.loadTree()).toBeNull();
  });

  test('clear removes stored data', () => {
    storage.saveTree([new RedDotData('x').toJSON()]);
    storage.clear();
    expect(storage.loadTree()).toBeNull();
  });

  test('getMeta returns saved metadata', () => {
    storage.saveTree([]);
    const meta = storage.getMeta();
    expect(meta).not.toBeNull();
    expect(meta!.version).toBe(1);
  });
});

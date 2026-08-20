import { RedDotData } from '../core/RedDotData';
import { RedDotType, RedDotPriority, RedDotDisplayStrategy } from '../config/RedDotType';

describe('RedDotData', () => {
  test('creates node with defaults', () => {
    const node = new RedDotData('mail');
    expect(node.id).toBe('mail');
    expect(node.count).toBe(0);
    expect(node.isLeaf).toBe(true);
    expect(node.parentId).toBeNull();
    expect(node.childIds).toEqual([]);
  });

  test('creates node with options', () => {
    const node = new RedDotData('mail.inbox', {
      parentId: 'mail',
      count: 5,
      type: RedDotType.NUMBER,
      priority: RedDotPriority.HIGH,
      isLeaf: true,
    });
    expect(node.parentId).toBe('mail');
    expect(node.count).toBe(5);
    expect(node.priority).toBe(RedDotPriority.HIGH);
  });

  test('serializes and deserializes', () => {
    const node = new RedDotData('mail', {
      count: 3,
      type: RedDotType.NUMBER,
      priority: RedDotPriority.HIGH,
      displayStrategy: RedDotDisplayStrategy.ALWAYS,
    });
    node.childIds = ['mail.inbox', 'mail.sent'];
    const json = node.toJSON();
    const restored = RedDotData.fromJSON(json);
    expect(restored.id).toBe('mail');
    expect(restored.count).toBe(3);
    expect(restored.childIds).toEqual(['mail.inbox', 'mail.sent']);
  });

  test('serialize / deserialize round-trip', () => {
    const node = new RedDotData('task', { count: 7, extra: { tag: 'test' } });
    const str = node.serialize();
    const restored = RedDotData.deserialize(str);
    expect(restored.count).toBe(7);
    expect(restored.extra).toEqual({ tag: 'test' });
  });
});

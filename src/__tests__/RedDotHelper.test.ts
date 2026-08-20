import {
  getParentId,
  getRootId,
  getDepth,
  isDescendant,
  getAncestorIds,
  formatCount,
  debounce,
  safeJsonParse,
  generateId,
} from '../utils/RedDotHelper';

describe('RedDotHelper', () => {
  test('getParentId', () => {
    expect(getParentId('mail.inbox')).toBe('mail');
    expect(getParentId('mail.inbox.urgent')).toBe('mail.inbox');
    expect(getParentId('mail')).toBeNull();
  });

  test('getRootId', () => {
    expect(getRootId('mail.inbox.urgent')).toBe('mail');
    expect(getRootId('mail')).toBe('mail');
  });

  test('getDepth', () => {
    expect(getDepth('mail')).toBe(0);
    expect(getDepth('mail.inbox')).toBe(1);
    expect(getDepth('mail.inbox.urgent')).toBe(2);
  });

  test('isDescendant', () => {
    expect(isDescendant('mail.inbox', 'mail')).toBe(true);
    expect(isDescendant('mail.inbox.urgent', 'mail')).toBe(true);
    expect(isDescendant('task', 'mail')).toBe(false);
    expect(isDescendant('mail', 'mail')).toBe(true);
  });

  test('getAncestorIds', () => {
    expect(getAncestorIds('mail.inbox.urgent')).toEqual(['mail.inbox', 'mail']);
    expect(getAncestorIds('mail')).toEqual([]);
  });

  test('formatCount', () => {
    expect(formatCount(0)).toBe('');
    expect(formatCount(5)).toBe('5');
    expect(formatCount(99)).toBe('99');
    expect(formatCount(100)).toBe('99+');
    expect(formatCount(100, 99, '99+')).toBe('99+');
    expect(formatCount(50, 20, 'MAX')).toBe('MAX');
  });

  test('debounce fires after delay', (done) => {
    let calls = 0;
    const fn = debounce(() => { calls++; }, 50);
    fn();
    fn();
    fn();
    setTimeout(() => {
      expect(calls).toBe(1);
      done();
    }, 100);
  });

  test('safeJsonParse returns fallback on invalid', () => {
    expect(safeJsonParse('invalid json', null)).toBeNull();
    expect(safeJsonParse('{"a":1}', null)).toEqual({ a: 1 });
  });

  test('generateId returns unique ids', () => {
    const a = generateId();
    const b = generateId();
    expect(a).not.toBe(b);
    expect(a).toMatch(/[0-9a-f-]{36}/);
  });
});

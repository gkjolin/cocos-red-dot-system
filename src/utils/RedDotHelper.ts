/**
 * @fileoverview 红点工具函数
 * 提供路径解析、树遍历、防抖/节流等通用工具。
 */

/**
 * 从点分路径推导父节点 id
 * @example getParentId('mail.inbox') => 'mail'
 * @example getParentId('mail') => null
 */
export function getParentId(id: string): string | null {
  const idx = id.lastIndexOf('.');
  return idx > 0 ? id.substring(0, idx) : null;
}

/**
 * 从点分路径推导根节点 id
 * @example getRootId('mail.inbox.urgent') => 'mail'
 */
export function getRootId(id: string): string {
  const idx = id.indexOf('.');
  return idx > 0 ? id.substring(0, idx) : id;
}

/**
 * 获取 id 在层级树中的深度（根节点深度为 0）
 * @example getDepth('mail.inbox.urgent') => 2
 */
export function getDepth(id: string): number {
  return id.split('.').length - 1;
}

/**
 * 判断 childId 是否为 parentId 的后代
 */
export function isDescendant(childId: string, parentId: string): boolean {
  return childId.startsWith(parentId + '.') || childId === parentId;
}

/**
 * 获取 id 的所有祖先 id（从近到远）
 * @example getAncestorIds('mail.inbox.urgent') => ['mail.inbox', 'mail']
 */
export function getAncestorIds(id: string): string[] {
  const parts = id.split('.');
  const ancestors: string[] = [];
  for (let i = parts.length - 1; i > 0; i--) {
    ancestors.push(parts.slice(0, i).join('.'));
  }
  return ancestors;
}

/**
 * 创建防抖函数
 * @param fn - 原始函数
 * @param delayMs - 延迟毫秒
 */
export function debounce<T extends (...args: unknown[]) => void>(
  fn: T,
  delayMs: number,
): (...args: Parameters<T>) => void {
  let timer: ReturnType<typeof setTimeout> | null = null;
  return (...args: Parameters<T>) => {
    if (timer !== null) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      fn(...args);
    }, delayMs);
  };
}

/**
 * 创建节流函数
 * @param fn - 原始函数
 * @param intervalMs - 最短间隔毫秒
 */
export function throttle<T extends (...args: unknown[]) => void>(
  fn: T,
  intervalMs: number,
): (...args: Parameters<T>) => void {
  let lastTime = 0;
  return (...args: Parameters<T>) => {
    const now = Date.now();
    if (now - lastTime >= intervalMs) {
      lastTime = now;
      fn(...args);
    }
  };
}

/**
 * 格式化红点数字（超出最大值时显示 maxText）
 * @param count - 数量
 * @param max - 最大显示数字（默认 99）
 * @param maxText - 超出后文字（默认 "99+"）
 */
export function formatCount(
  count: number,
  max = 99,
  maxText = '99+',
): string {
  if (count <= 0) return '';
  return count > max ? maxText : String(count);
}

/**
 * 安全地将字符串解析为 JSON，失败时返回 fallback
 */
export function safeJsonParse<T>(str: string, fallback: T): T {
  try {
    return JSON.parse(str) as T;
  } catch {
    return fallback;
  }
}

/**
 * 深度合并两个对象（只合并普通对象，数组直接替换）
 */
export function deepMerge<T extends Record<string, unknown>>(
  target: T,
  source: Partial<T>,
): T {
  const result = { ...target };
  for (const key of Object.keys(source) as (keyof T)[]) {
    const sv = source[key];
    const tv = target[key];
    if (
      sv !== null &&
      typeof sv === 'object' &&
      !Array.isArray(sv) &&
      tv !== null &&
      typeof tv === 'object' &&
      !Array.isArray(tv)
    ) {
      result[key] = deepMerge(
        tv as Record<string, unknown>,
        sv as Record<string, unknown>,
      ) as T[keyof T];
    } else if (sv !== undefined) {
      result[key] = sv as T[keyof T];
    }
  }
  return result;
}

/**
 * 生成简单的 UUID v4（不依赖外部库）
 */
export function generateId(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

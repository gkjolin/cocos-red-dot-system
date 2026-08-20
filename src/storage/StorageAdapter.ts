/**
 * @fileoverview 存储适配器
 * 抽象存储后端，支持 LocalStorage、内存存储等多种实现。
 */

/** 存储后端接口 */
export interface IStorageAdapter {
  /** 存储键值对 */
  setItem(key: string, value: string): void | Promise<void>;
  /** 读取值，不存在返回 null */
  getItem(key: string): string | null | Promise<string | null>;
  /** 删除键 */
  removeItem(key: string): void | Promise<void>;
  /** 清空所有键（可选） */
  clear?(): void | Promise<void>;
  /** 获取所有 key（可选） */
  keys?(): string[] | Promise<string[]>;
}

/**
 * 基于浏览器 localStorage 的适配器
 * 在 Cocos Creator 中可替换为 cc.sys.localStorage
 */
export class LocalStorageAdapter implements IStorageAdapter {
  private readonly storage: Storage;

  constructor(storage: Storage = globalThis.localStorage) {
    this.storage = storage;
  }

  public setItem(key: string, value: string): void {
    this.storage.setItem(key, value);
  }

  public getItem(key: string): string | null {
    return this.storage.getItem(key);
  }

  public removeItem(key: string): void {
    this.storage.removeItem(key);
  }

  public clear(): void {
    this.storage.clear();
  }

  public keys(): string[] {
    const result: string[] = [];
    for (let i = 0; i < this.storage.length; i++) {
      const k = this.storage.key(i);
      if (k !== null) result.push(k);
    }
    return result;
  }
}

/**
 * 内存存储适配器（无持久化，测试/环境降级用）
 */
export class MemoryStorageAdapter implements IStorageAdapter {
  private store: Map<string, string> = new Map();

  public setItem(key: string, value: string): void {
    this.store.set(key, value);
  }

  public getItem(key: string): string | null {
    return this.store.get(key) ?? null;
  }

  public removeItem(key: string): void {
    this.store.delete(key);
  }

  public clear(): void {
    this.store.clear();
  }

  public keys(): string[] {
    return [...this.store.keys()];
  }
}

/**
 * 带命名空间前缀的存储适配器包装器
 */
export class NamespacedStorageAdapter implements IStorageAdapter {
  private readonly inner: IStorageAdapter;
  private readonly prefix: string;

  constructor(inner: IStorageAdapter, prefix: string) {
    this.inner = inner;
    this.prefix = prefix;
  }

  private prefixed(key: string): string {
    return `${this.prefix}${key}`;
  }

  public setItem(key: string, value: string): void | Promise<void> {
    return this.inner.setItem(this.prefixed(key), value);
  }

  public getItem(key: string): string | null | Promise<string | null> {
    return this.inner.getItem(this.prefixed(key));
  }

  public removeItem(key: string): void | Promise<void> {
    return this.inner.removeItem(this.prefixed(key));
  }

  public async clear(): Promise<void> {
    const allKeys = await Promise.resolve(this.inner.keys?.() ?? []);
    for (const k of allKeys) {
      if (k.startsWith(this.prefix)) {
        await Promise.resolve(this.inner.removeItem(k));
      }
    }
  }

  public async keys(): Promise<string[]> {
    const allKeys = await Promise.resolve(this.inner.keys?.() ?? []);
    return allKeys
      .filter((k) => k.startsWith(this.prefix))
      .map((k) => k.substring(this.prefix.length));
  }
}

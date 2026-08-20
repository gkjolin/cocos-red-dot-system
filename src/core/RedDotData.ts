/**
 * @fileoverview 红点数据模型
 * 定义红点节点的完整数据结构，支持树形组织和泛型扩展字段。
 */

import { RedDotType, RedDotPriority, RedDotDisplayStrategy } from '../config/RedDotType';

/** 红点节点的核心数据接口（支持泛型扩展字段） */
export interface IRedDotData<T = unknown> {
  /** 唯一标识，使用点分路径表示层级，例如 "mail.inbox" */
  readonly id: string;
  /** 父节点 id，根节点为 null */
  parentId: string | null;
  /** 子节点 id 列表（有序） */
  childIds: string[];
  /** 红点计数（叶子节点由业务设置；非叶子节点由子节点汇总） */
  count: number;
  /** 红点类型 */
  type: RedDotType;
  /** 优先级 */
  priority: RedDotPriority;
  /** 显示策略 */
  displayStrategy: RedDotDisplayStrategy;
  /** 是否为叶子节点（叶子节点由业务代码直接写入计数） */
  isLeaf: boolean;
  /** 最后更新时间戳（ms） */
  updatedAt: number;
  /** 业务扩展字段 */
  extra?: T;
}

/** 创建红点节点时的可选参数 */
export type RedDotDataOptions<T = unknown> = Partial<
  Omit<IRedDotData<T>, 'id' | 'childIds' | 'updatedAt'>
>;

/**
 * 红点数据节点实现类
 *
 * @example
 * ```typescript
 * const node = new RedDotData('mail.inbox');
 * node.count = 5;
 * ```
 */
export class RedDotData<T = unknown> implements IRedDotData<T> {
  public readonly id: string;
  public parentId: string | null;
  public childIds: string[];
  public count: number;
  public type: RedDotType;
  public priority: RedDotPriority;
  public displayStrategy: RedDotDisplayStrategy;
  public isLeaf: boolean;
  public updatedAt: number;
  public extra?: T;

  constructor(id: string, options: RedDotDataOptions<T> = {}) {
    this.id = id;
    this.parentId = options.parentId ?? null;
    this.childIds = [];
    this.count = options.count ?? 0;
    this.type = options.type ?? RedDotType.NUMBER;
    this.priority = options.priority ?? RedDotPriority.NORMAL;
    this.displayStrategy =
      options.displayStrategy ?? RedDotDisplayStrategy.COUNT_ONLY;
    this.isLeaf = options.isLeaf ?? true;
    this.updatedAt = Date.now();
    this.extra = options.extra;
  }

  /**
   * 序列化为 JSON 字符串（用于持久化）
   */
  public serialize(): string {
    return JSON.stringify(this.toJSON());
  }

  /**
   * 转换为普通对象（用于存储/传输）
   */
  public toJSON(): IRedDotData<T> {
    return {
      id: this.id,
      parentId: this.parentId,
      childIds: [...this.childIds],
      count: this.count,
      type: this.type,
      priority: this.priority,
      displayStrategy: this.displayStrategy,
      isLeaf: this.isLeaf,
      updatedAt: this.updatedAt,
      extra: this.extra,
    };
  }

  /**
   * 从 JSON 对象还原数据节点
   * @param json - 序列化后的普通对象
   */
  public static fromJSON<T = unknown>(json: IRedDotData<T>): RedDotData<T> {
    const node = new RedDotData<T>(json.id, {
      parentId: json.parentId,
      count: json.count,
      type: json.type,
      priority: json.priority,
      displayStrategy: json.displayStrategy,
      isLeaf: json.isLeaf,
      extra: json.extra,
    });
    node.childIds = [...json.childIds];
    node.updatedAt = json.updatedAt;
    return node;
  }

  /**
   * 从 JSON 字符串还原
   * @param str - 序列化字符串
   */
  public static deserialize<T = unknown>(str: string): RedDotData<T> {
    const json = JSON.parse(str) as IRedDotData<T>;
    return RedDotData.fromJSON(json);
  }
}

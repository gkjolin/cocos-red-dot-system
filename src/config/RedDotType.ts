/**
 * @fileoverview 红点类型定义
 * 集中管理所有红点类型常量，方便统一维护和扩展。
 */

/** 内置红点类型枚举 */
export enum RedDotType {
  /** 普通红点（仅显示圆点） */
  PLAIN = 'plain',
  /** 数字红点（显示数字计数） */
  NUMBER = 'number',
  /** 文字红点（显示自定义文字） */
  TEXT = 'text',
  /** 图标红点（显示图标） */
  ICON = 'icon',
}

/** 红点优先级 */
export enum RedDotPriority {
  LOW = 0,
  NORMAL = 1,
  HIGH = 2,
  CRITICAL = 3,
}

/** 红点显示策略 */
export enum RedDotDisplayStrategy {
  /** 始终显示 */
  ALWAYS = 'always',
  /** 仅显示自身 */
  SELF_ONLY = 'self_only',
  /** 仅显示数量 > 0 时 */
  COUNT_ONLY = 'count_only',
}

/** 常用业务红点 Key 命名空间 */
export const RedDotKeys = {
  // 邮件系统
  MAIL: 'mail',
  MAIL_INBOX: 'mail.inbox',
  MAIL_SENT: 'mail.sent',

  // 任务系统
  TASK: 'task',
  TASK_DAILY: 'task.daily',
  TASK_WEEKLY: 'task.weekly',
  TASK_MAIN: 'task.main',

  // 商城系统
  SHOP: 'shop',
  SHOP_NEW_ITEMS: 'shop.new_items',
  SHOP_DISCOUNT: 'shop.discount',

  // 活动系统
  ACTIVITY: 'activity',
  ACTIVITY_EVENT: 'activity.event',
  ACTIVITY_SEASONAL: 'activity.seasonal',

  // 系统通知
  NOTICE: 'notice',
  NOTICE_SYSTEM: 'notice.system',
  NOTICE_UPDATE: 'notice.update',
} as const;

export type RedDotKey = (typeof RedDotKeys)[keyof typeof RedDotKeys] | string;

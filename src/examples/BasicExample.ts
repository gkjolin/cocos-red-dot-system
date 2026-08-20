/**
 * @fileoverview 基础使用示例
 * 演示红点系统的基本 API：注册、设置计数、事件订阅。
 */

import { RedDotManager } from '../core/RedDotManager';
import { RedDotEventType } from '../core/RedDotEvent';
import { RedDotEventBus } from '../core/RedDotEvent';
import { RedDotKeys } from '../config/RedDotType';
import { Logger, LogLevel } from '../utils/Logger';

/**
 * 基础示例入口
 */
export function runBasicExample(): void {
  // 1. 启用调试日志
  Logger.setLevel(LogLevel.DEBUG);

  const mgr = RedDotManager.getInstance();
  const bus = RedDotEventBus.getInstance();

  // 2. 初始化管理器
  mgr.init();

  // 3. 注册红点树
  //    mail
  //    ├── mail.inbox  (叶子)
  //    └── mail.sent   (叶子)
  mgr.register(RedDotKeys.MAIL);
  mgr.register(RedDotKeys.MAIL_INBOX, { isLeaf: true });
  mgr.register(RedDotKeys.MAIL_SENT, { isLeaf: true });

  // 任务树
  mgr.register(RedDotKeys.TASK);
  mgr.register(RedDotKeys.TASK_DAILY, { isLeaf: true });
  mgr.register(RedDotKeys.TASK_WEEKLY, { isLeaf: true });

  // 4. 订阅变更事件
  bus.on(RedDotEventType.COUNT_CHANGED, ({ id, count, prevCount }) => {
    console.log(`[Event] ${id}: ${prevCount} → ${count}`);
  });

  // 5. 设置叶子节点计数
  console.log('\n--- Setting mail.inbox = 5 ---');
  mgr.setCount(RedDotKeys.MAIL_INBOX, 5);
  console.log('mail:', mgr.getCount(RedDotKeys.MAIL));         // 5
  console.log('mail.inbox:', mgr.getCount(RedDotKeys.MAIL_INBOX)); // 5
  console.log('mail.sent:', mgr.getCount(RedDotKeys.MAIL_SENT));   // 0

  console.log('\n--- Setting mail.sent = 2 ---');
  mgr.setCount(RedDotKeys.MAIL_SENT, 2);
  console.log('mail:', mgr.getCount(RedDotKeys.MAIL)); // 7

  console.log('\n--- Clearing mail.inbox ---');
  mgr.clearCount(RedDotKeys.MAIL_INBOX);
  console.log('mail:', mgr.getCount(RedDotKeys.MAIL)); // 2

  console.log('\n--- Tree dump ---');
  console.log(mgr.printTree());

  // 6. hasRedDot 查询
  console.log('\nmail has red dot:', mgr.hasRedDot(RedDotKeys.MAIL));   // true
  console.log('task has red dot:', mgr.hasRedDot(RedDotKeys.TASK));   // false

  // 7. onCountChanged 快捷订阅
  const unsubscribe = mgr.onCountChanged(RedDotKeys.TASK_DAILY, (count) => {
    console.log(`[Shortcut] task.daily = ${count}`);
  });

  mgr.setCount(RedDotKeys.TASK_DAILY, 3);
  unsubscribe(); // 取消订阅

  // 8. 清理
  mgr.reset();
  bus.clear();
  console.log('\nBasic example done.');
}

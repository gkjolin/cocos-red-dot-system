# Cocos Creator 生产级红点系统 (Red Dot Notification System)

一个为 **Cocos Creator** 设计的生产级红点提示系统，支持树形级联、实时通知、持久化存储、网络同步和完整的性能优化。

---

## 目录

- [特性](#特性)
- [架构概览](#架构概览)
- [快速上手](#快速上手)
- [核心模块 API](#核心模块-api)
- [设计原则](#设计原则)
- [性能优化指南](#性能优化指南)
- [扩展指南](#扩展指南)
- [最佳实践](#最佳实践)
- [运行测试](#运行测试)

---

## 特性

| 特性 | 描述 |
|------|------|
| 🌲 **树形结构** | 点分路径自动推导父子关系，父节点计数 = 子节点总和 |
| ⚡ **实时通知** | 类型安全的事件总线，零轮询 |
| 💾 **数据持久化** | 可插拔存储适配器（LocalStorage / 内存 / 自定义） |
| 🌐 **网络同步** | 增量拉取 + 离线队列 + Last-Write-Wins 冲突解决 |
| 🚀 **性能优化** | 批处理、防抖、对象池、性能指标收集 |
| 🎨 **多类型红点** | PLAIN / NUMBER / TEXT / ICON，支持自定义动画 |
| 🔧 **强类型** | 完整 TypeScript 类型定义，严格模式 |

---

## 架构概览

```
src/
├── core/
│   ├── RedDotData.ts       # 数据模型（节点结构 + 序列化）
│   ├── RedDotManager.ts    # 管理器单例（CRUD + 级联 + 事件）
│   └── RedDotEvent.ts      # 类型安全事件总线
├── components/
│   ├── RedDotNode.ts       # UI 组件逻辑 + 对象池
│   └── RedDotViewGroup.ts  # 视图组（批量生命周期管理）
├── config/
│   ├── RedDotConfig.ts     # 全局配置管理（单例）
│   └── RedDotType.ts       # 类型/优先级/业务 Key 枚举
├── storage/
│   ├── StorageAdapter.ts   # 存储适配器接口 + 实现
│   └── RedDotStorage.ts    # 持久化管理（版本校验）
├── sync/
│   ├── SyncQueue.ts        # 离线操作队列
│   └── RedDotSync.ts       # 网络同步（增量 + 冲突解决）
├── utils/
│   ├── Logger.ts           # 结构化日志
│   ├── Performance.ts      # 性能指标收集（p95/avg/min/max）
│   └── RedDotHelper.ts     # 工具函数（路径/防抖/格式化）
└── examples/
    ├── BasicExample.ts     # 基础使用
    ├── AdvancedExample.ts  # 进阶（批处理/对象池/持久化）
    └── NetworkExample.ts   # 网络同步
```

### 数据流

```
业务代码
  │ setCount('mail.inbox', 5)
  ▼
RedDotManager
  ├─ 更新叶子节点 count
  ├─ 级联重算祖先节点 count
  ├─ 发射 COUNT_CHANGED 事件（即时）
  └─ 调度 BATCH_FLUSH（16ms 聚合）
          │
          ▼
    RedDotEventBus
          │
          ▼
    RedDotNode (UI)  ─►  IRedDotView.setVisible / setText
```

---

## 快速上手

### 安装

```bash
npm install
npm run build
```

### 基础用法

```typescript
import { RedDotManager, RedDotEventBus, RedDotEventType } from './src';

const mgr = RedDotManager.getInstance();
mgr.init();

// 注册红点树（点分路径自动推导父子关系）
mgr.register('mail');
mgr.register('mail.inbox', { isLeaf: true });
mgr.register('mail.sent',  { isLeaf: true });

// 监听变更
RedDotEventBus.getInstance().on(RedDotEventType.COUNT_CHANGED, ({ id, count }) => {
  console.log(`${id} = ${count}`);
});

// 设置计数
mgr.setCount('mail.inbox', 5);
// => mail.inbox = 5
// => mail = 5（自动级联）

mgr.setCount('mail.sent', 2);
// => mail.sent = 2
// => mail = 7

// 查询
console.log(mgr.getCount('mail'));   // 7
console.log(mgr.hasRedDot('mail')); // true
```

### 绑定 UI

```typescript
import { IRedDotView, RedDotViewGroup } from './src';

// 实现 IRedDotView（对应 Cocos Creator 的 Node/Component）
class MailBadge implements IRedDotView {
  setVisible(v: boolean) { /* 显示/隐藏红点节点 */ }
  setText(t: string)     { /* 设置数字 Label */ }
  playEnterAnimation()   { /* 缩放弹入动画 */ }
}

// 视图组（适合场景切换）
const group = new RedDotViewGroup({ name: 'MainHUD' });
group.add({ id: 'mail', enableAnimation: true }, new MailBadge());
group.add({ id: 'task' }, new TaskBadge());
group.mount();   // onEnable / 场景加载
// ...
group.unmount(); // onDisable / 场景卸载
```

### 持久化

```typescript
import { RedDotStorage, LocalStorageAdapter } from './src';

const storage = new RedDotStorage(new LocalStorageAdapter(), 1);
mgr.init({ storage, loadOnInit: true, autoSave: true });
// 每次 setCount 后自动持久化，下次启动时自动恢复
```

### 网络同步

```typescript
import { RedDotSync } from './src';

const sync = new RedDotSync(myHttpAdapter, {
  baseUrl: '/api/reddot',
  pollIntervalMs: 30_000,
  timeoutMs: 5_000,
});
sync.start();
sync.pushUpdate({ id: 'mail.inbox', count: 3, updatedAt: Date.now() });
sync.setOnline(true); // 网络恢复时自动刷新离线队列
```

---

## 核心模块 API

### RedDotManager

| 方法 | 描述 |
|------|------|
| `getInstance()` | 获取单例 |
| `init(options?)` | 初始化（存储、性能监控等） |
| `register(id, options?)` | 注册节点（幂等） |
| `registerBatch(list)` | 批量注册 |
| `unregister(id)` | 注销节点（递归删除子节点） |
| `setCount(id, n)` | 设置叶子节点计数（自动级联） |
| `addCount(id, delta)` | 增量修改计数 |
| `clearCount(id)` | 清零叶子节点 |
| `clearTree(id)` | 清零树下所有叶子 |
| `setBatch(map)` | 批量设置（一次性级联） |
| `getCount(id)` | 获取计数 |
| `hasRedDot(id)` | 是否有红点 |
| `getNode(id)` | 获取节点数据（只读） |
| `onCountChanged(id, fn)` | 订阅节点变更（返回取消函数） |
| `saveToStorage()` | 手动持久化 |
| `loadFromStorage()` | 手动恢复 |
| `printTree()` | 打印树结构（调试） |

### 事件类型 (RedDotEventType)

| 事件 | 载荷 | 说明 |
|------|------|------|
| `COUNT_CHANGED` | `{ id, count, prevCount }` | 节点计数变更 |
| `NODE_CREATED` | `{ id }` | 节点注册 |
| `NODE_DELETED` | `{ id }` | 节点注销 |
| `BATCH_FLUSH` | `{ ids }` | 批量刷新完成 |
| `STORAGE_SAVED` | `{ keys }` | 持久化完成 |
| `SYNC_COMPLETED` | `{ updated }` | 同步成功 |
| `SYNC_FAILED` | `{ error }` | 同步失败 |
| `SYSTEM_READY` | `{}` | 系统初始化完成 |

---

## 设计原则

| 原则 | 实现方式 |
|------|------|
| **单一职责** | 每个模块只负责一个关注点（数据/事件/UI/存储/同步） |
| **高内聚低耦合** | 模块间通过接口和事件通信，不直接引用 |
| **事件驱动** | 发布-订阅模式，UI 层与业务层完全解耦 |
| **观察者模式** | RedDotEventBus 实现发布-订阅 |
| **工厂/单例** | Manager/Config 采用单例，组件采用工厂 |
| **缓存-失效** | 非叶子节点缓存聚合计数，变更时精准失效 |
| **接口隔离** | IStorageAdapter / IRedDotView / HttpAdapter 均为接口 |

---

## 性能优化指南

### 1. 批处理

```typescript
// ✅ 批量设置，只触发一次级联
mgr.setBatch({ 'shop.a': 3, 'shop.b': 5 });
```

### 2. BATCH_FLUSH 合并 UI 更新

```typescript
bus.on(RedDotEventType.BATCH_FLUSH, ({ ids }) => {
  ids.forEach(id => updateUI(id, mgr.getCount(id)));
});
```

### 3. 对象池

```typescript
const pool = new RedDotNodePool();
pool.acquire({ id: 'mail' }, view);
pool.release('mail');
```

### 4. 性能监控

```typescript
RedDotConfig.getInstance().update({
  enablePerformanceMonitoring: true,
  performanceWarnThresholdMs: 16,
});
PerformanceMonitor.getInstance().getAllStats().forEach(s => {
  console.log(`${s.name}: avg=${s.avgMs.toFixed(2)}ms p95=${s.p95Ms.toFixed(2)}ms`);
});
```

---

## 扩展指南

### 自定义存储后端（如 cc.sys.localStorage）

```typescript
import { IStorageAdapter } from './src';

class CocosStorageAdapter implements IStorageAdapter {
  setItem(key: string, value: string) { cc.sys.localStorage.setItem(key, value); }
  getItem(key: string) { return cc.sys.localStorage.getItem(key); }
  removeItem(key: string) { cc.sys.localStorage.removeItem(key); }
}
```

### 自定义日志后端（接入 Sentry 等）

```typescript
import { Logger, LogBackend, LogRecord, LogLevel } from './src';

class SentryBackend implements LogBackend {
  write(record: LogRecord) {
    if (record.level >= LogLevel.ERROR) {
      Sentry.captureException(new Error(record.message), { extra: record.data });
    }
  }
}
Logger.addBackend(new SentryBackend());
```

---

## 最佳实践

1. **使用点分路径命名**：`mail.inbox.urgent` 自动推导父子关系
2. **只在叶子节点调用 `setCount`**：父节点计数由系统自动聚合
3. **场景切换时 unmount 视图组**：避免内存泄漏
4. **批量初始化用 `registerBatch`**：减少启动时的级联计算
5. **网络同步用增量更新**：`fetchDelta(lastSyncAt)` 而非 `fetchAll()`
6. **避免在 COUNT_CHANGED 回调中再次调用 setCount**：可能导致递归

---

## 运行测试

```bash
npm install
npm test      # 运行单元测试（Jest）44 个测试用例
npm run build # TypeScript 编译
```

---

## License

MIT

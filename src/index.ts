/**
 * @fileoverview 红点系统入口
 * 统一导出所有公共 API。
 */

// Core
export { RedDotData } from './core/RedDotData';
export type { IRedDotData, RedDotDataOptions } from './core/RedDotData';
export { RedDotManager } from './core/RedDotManager';
export type { RedDotManagerOptions } from './core/RedDotManager';
export { RedDotEventBus, RedDotEventType } from './core/RedDotEvent';
export type { RedDotEventHandler, RedDotEventPayloadMap } from './core/RedDotEvent';

// Config
export { RedDotConfig } from './config/RedDotConfig';
export type { RedDotSystemConfig, RedDotAppearanceConfig } from './config/RedDotConfig';
export { RedDotType, RedDotPriority, RedDotDisplayStrategy, RedDotKeys } from './config/RedDotType';
export type { RedDotKey } from './config/RedDotType';

// Components
export { RedDotNode, RedDotNodePool } from './components/RedDotNode';
export type { IRedDotView, RedDotNodeConfig } from './components/RedDotNode';
export { RedDotViewGroup } from './components/RedDotViewGroup';
export type { RedDotViewGroupConfig } from './components/RedDotViewGroup';

// Storage
export { RedDotStorage } from './storage/RedDotStorage';
export { LocalStorageAdapter, MemoryStorageAdapter, NamespacedStorageAdapter } from './storage/StorageAdapter';
export type { IStorageAdapter } from './storage/StorageAdapter';

// Sync
export { RedDotSync } from './sync/RedDotSync';
export type { HttpAdapter, ServerRedDotPayload, RedDotSyncConfig } from './sync/RedDotSync';
export { SyncQueue, SyncOpType } from './sync/SyncQueue';
export type { SyncOperation } from './sync/SyncQueue';

// Utils
export { Logger, LogLevel } from './utils/Logger';
export type { LogRecord, LogBackend } from './utils/Logger';
export { PerformanceMonitor } from './utils/Performance';
export type { PerformanceSample, PerformanceStats } from './utils/Performance';
export {
  getParentId,
  getRootId,
  getDepth,
  isDescendant,
  getAncestorIds,
  debounce,
  throttle,
  formatCount,
  safeJsonParse,
  deepMerge,
  generateId,
} from './utils/RedDotHelper';

/**
 * @fileoverview 红点系统配置
 * 集中管理所有可调整的配置项，支持运行时热更新。
 */

import { RedDotType, RedDotPriority, RedDotDisplayStrategy } from './RedDotType';

/** 单个红点的外观配置 */
export interface RedDotAppearanceConfig {
  /** 背景颜色（CSS color 字符串，兼容 Cocos Color） */
  backgroundColor: string;
  /** 文字颜色 */
  textColor: string;
  /** 最大显示数字，超过后显示 maxCountText */
  maxCount: number;
  /** 超出最大数字后的显示文字 */
  maxCountText: string;
  /** 圆点尺寸（像素） */
  dotSize: number;
  /** 是否启用闪烁动画 */
  enablePulse: boolean;
  /** 闪烁周期（秒） */
  pulseDuration: number;
}

/** 全局系统配置 */
export interface RedDotSystemConfig {
  /** 是否开启调试日志 */
  debug: boolean;
  /** 防抖延迟（毫秒），0 表示关闭 */
  debounceMs: number;
  /** 批量刷新时间窗口（毫秒） */
  batchWindowMs: number;
  /** 持久化 key 前缀 */
  storageKeyPrefix: string;
  /** 持久化数据版本 */
  storageVersion: number;
  /** 是否启用性能监控 */
  enablePerformanceMonitoring: boolean;
  /** 性能警告阈值（毫秒） */
  performanceWarnThresholdMs: number;
  /** 外观配置映射，key 为 RedDotType */
  appearance: Record<string, RedDotAppearanceConfig>;
  /** 默认显示策略 */
  defaultDisplayStrategy: RedDotDisplayStrategy;
  /** 默认优先级 */
  defaultPriority: RedDotPriority;
}

const defaultAppearance: RedDotAppearanceConfig = {
  backgroundColor: '#FF4444',
  textColor: '#FFFFFF',
  maxCount: 99,
  maxCountText: '99+',
  dotSize: 16,
  enablePulse: false,
  pulseDuration: 1.0,
};

/**
 * 红点配置管理器（单例）
 *
 * @example
 * ```typescript
 * RedDotConfig.getInstance().update({ debug: true, debounceMs: 100 });
 * const config = RedDotConfig.getInstance().get();
 * ```
 */
export class RedDotConfig {
  private static instance: RedDotConfig;

  private config: RedDotSystemConfig = {
    debug: false,
    debounceMs: 50,
    batchWindowMs: 16,
    storageKeyPrefix: 'rds_',
    storageVersion: 1,
    enablePerformanceMonitoring: false,
    performanceWarnThresholdMs: 16,
    defaultDisplayStrategy: RedDotDisplayStrategy.COUNT_ONLY,
    defaultPriority: RedDotPriority.NORMAL,
    appearance: {
      [RedDotType.PLAIN]: { ...defaultAppearance },
      [RedDotType.NUMBER]: { ...defaultAppearance },
      [RedDotType.TEXT]: { ...defaultAppearance, dotSize: 20 },
      [RedDotType.ICON]: { ...defaultAppearance, dotSize: 24 },
    },
  };

  private constructor() {}

  /** 获取单例 */
  public static getInstance(): RedDotConfig {
    if (!RedDotConfig.instance) {
      RedDotConfig.instance = new RedDotConfig();
    }
    return RedDotConfig.instance;
  }

  /** 获取当前配置（只读拷贝） */
  public get(): Readonly<RedDotSystemConfig> {
    return { ...this.config };
  }

  /**
   * 合并更新配置
   * @param partial - 要更新的配置字段
   */
  public update(partial: Partial<RedDotSystemConfig>): void {
    this.config = { ...this.config, ...partial };
  }

  /**
   * 更新某类型的外观配置
   * @param type - 红点类型
   * @param appearance - 外观配置
   */
  public updateAppearance(
    type: string,
    appearance: Partial<RedDotAppearanceConfig>,
  ): void {
    this.config.appearance[type] = {
      ...(this.config.appearance[type] ?? defaultAppearance),
      ...appearance,
    };
  }

  /**
   * 获取某类型外观配置
   * @param type - 红点类型
   */
  public getAppearance(type: string): RedDotAppearanceConfig {
    return this.config.appearance[type] ?? defaultAppearance;
  }

  /** 重置为默认配置（测试用） */
  public reset(): void {
    RedDotConfig.instance = new RedDotConfig();
  }
}

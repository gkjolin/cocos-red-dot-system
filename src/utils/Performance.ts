/**
 * @fileoverview 性能监控工具
 * 提供耗时测量、指标收集和性能报告功能。
 */

export interface PerformanceSample {
  name: string;
  durationMs: number;
  timestamp: number;
}

export interface PerformanceStats {
  name: string;
  count: number;
  totalMs: number;
  avgMs: number;
  minMs: number;
  maxMs: number;
  p95Ms: number;
}

/**
 * 性能监控器（单例）
 *
 * @example
 * ```typescript
 * const perf = PerformanceMonitor.getInstance();
 *
 * const end = perf.start('updateTree');
 * // ... some work ...
 * end(); // 自动记录耗时
 *
 * console.log(perf.getStats('updateTree'));
 * ```
 */
export class PerformanceMonitor {
  private static instance: PerformanceMonitor;
  private samples: Map<string, PerformanceSample[]> = new Map();
  private enabled = false;
  private warnThresholdMs = 16;

  private constructor() {}

  public static getInstance(): PerformanceMonitor {
    if (!PerformanceMonitor.instance) {
      PerformanceMonitor.instance = new PerformanceMonitor();
    }
    return PerformanceMonitor.instance;
  }

  /** 启用/禁用性能监控 */
  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
  }

  /** 设置慢操作警告阈值（毫秒） */
  public setWarnThreshold(ms: number): void {
    this.warnThresholdMs = ms;
  }

  /**
   * 开始计时，返回结束计时函数
   * @param name - 指标名称
   * @returns 调用此函数结束计时并记录
   */
  public start(name: string): () => void {
    if (!this.enabled) return () => {};
    const startTime = performance.now();
    return () => {
      const durationMs = performance.now() - startTime;
      this.record(name, durationMs);
    };
  }

  /**
   * 测量同步函数执行时间
   * @param name - 指标名称
   * @param fn - 要测量的函数
   */
  public measure<T>(name: string, fn: () => T): T {
    if (!this.enabled) return fn();
    const end = this.start(name);
    const result = fn();
    end();
    return result;
  }

  /**
   * 测量异步函数执行时间
   * @param name - 指标名称
   * @param fn - 要测量的异步函数
   */
  public async measureAsync<T>(name: string, fn: () => Promise<T>): Promise<T> {
    if (!this.enabled) return fn();
    const end = this.start(name);
    const result = await fn();
    end();
    return result;
  }

  private record(name: string, durationMs: number): void {
    if (!this.samples.has(name)) {
      this.samples.set(name, []);
    }
    const samples = this.samples.get(name)!;
    samples.push({ name, durationMs, timestamp: Date.now() });

    // 保留最近 500 个样本
    if (samples.length > 500) {
      samples.shift();
    }

    if (durationMs > this.warnThresholdMs) {
      console.warn(
        `[Performance] Slow operation "${name}": ${durationMs.toFixed(2)}ms (threshold: ${this.warnThresholdMs}ms)`,
      );
    }
  }

  /**
   * 获取统计信息
   * @param name - 指标名称
   */
  public getStats(name: string): PerformanceStats | null {
    const samples = this.samples.get(name);
    if (!samples || samples.length === 0) return null;

    const durations = samples.map((s) => s.durationMs).sort((a, b) => a - b);
    const total = durations.reduce((a, b) => a + b, 0);
    const p95Index = Math.floor(durations.length * 0.95);

    return {
      name,
      count: durations.length,
      totalMs: total,
      avgMs: total / durations.length,
      minMs: durations[0],
      maxMs: durations[durations.length - 1],
      p95Ms: durations[p95Index] ?? durations[durations.length - 1],
    };
  }

  /** 获取所有指标统计 */
  public getAllStats(): PerformanceStats[] {
    const result: PerformanceStats[] = [];
    for (const name of this.samples.keys()) {
      const stats = this.getStats(name);
      if (stats) result.push(stats);
    }
    return result;
  }

  /** 清空所有指标（测试用） */
  public clear(): void {
    this.samples.clear();
  }
}

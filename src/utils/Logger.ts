/**
 * @fileoverview 结构化日志工具
 * 支持级别过滤、格式化输出和外部日志后端接入。
 */

/** 日志级别 */
export enum LogLevel {
  DEBUG = 0,
  INFO = 1,
  WARN = 2,
  ERROR = 3,
  SILENT = 4,
}

/** 日志记录结构 */
export interface LogRecord {
  level: LogLevel;
  module: string;
  message: string;
  timestamp: number;
  data?: unknown;
}

/** 外部日志后端接口 */
export interface LogBackend {
  write(record: LogRecord): void;
}

/**
 * 结构化日志器
 *
 * @example
 * ```typescript
 * const log = Logger.getLogger('RedDotManager');
 * log.info('Manager initialized');
 * log.warn('Slow update', { durationMs: 20 });
 * ```
 */
export class Logger {
  private static globalLevel: LogLevel = LogLevel.INFO;
  private static backends: LogBackend[] = [];
  private static history: LogRecord[] = [];
  private static maxHistory = 200;

  private readonly module: string;

  private constructor(module: string) {
    this.module = module;
  }

  /** 获取命名日志器 */
  public static getLogger(module: string): Logger {
    return new Logger(module);
  }

  /** 设置全局日志级别 */
  public static setLevel(level: LogLevel): void {
    Logger.globalLevel = level;
  }

  /** 注册外部日志后端 */
  public static addBackend(backend: LogBackend): void {
    Logger.backends.push(backend);
  }

  /** 获取最近日志历史 */
  public static getHistory(): LogRecord[] {
    return [...Logger.history];
  }

  /** 清空历史（测试用） */
  public static clearHistory(): void {
    Logger.history = [];
  }

  public debug(message: string, data?: unknown): void {
    this.write(LogLevel.DEBUG, message, data);
  }

  public info(message: string, data?: unknown): void {
    this.write(LogLevel.INFO, message, data);
  }

  public warn(message: string, data?: unknown): void {
    this.write(LogLevel.WARN, message, data);
  }

  public error(message: string, data?: unknown): void {
    this.write(LogLevel.ERROR, message, data);
  }

  private write(level: LogLevel, message: string, data?: unknown): void {
    if (level < Logger.globalLevel) return;

    const record: LogRecord = {
      level,
      module: this.module,
      message,
      timestamp: Date.now(),
      data,
    };

    // 保存历史
    Logger.history.push(record);
    if (Logger.history.length > Logger.maxHistory) {
      Logger.history.shift();
    }

    // 外部后端
    for (const backend of Logger.backends) {
      try {
        backend.write(record);
      } catch {
        // 忽略后端错误，避免影响主流程
      }
    }

    // 控制台输出
    const prefix = `[${new Date(record.timestamp).toISOString()}][${this.module}]`;
    const args = data !== undefined ? [prefix, message, data] : [prefix, message];
    switch (level) {
      case LogLevel.DEBUG:
        console.debug(...args);
        break;
      case LogLevel.INFO:
        console.info(...args);
        break;
      case LogLevel.WARN:
        console.warn(...args);
        break;
      case LogLevel.ERROR:
        console.error(...args);
        break;
    }
  }
}

import winston from 'winston';
import { join } from 'path';
import { existsSync, mkdirSync } from 'fs';

type LogLevel = 'error' | 'warn' | 'info' | 'debug';

// Custom format that combines timestamp, level, message and metadata
const customFormat = winston.format.combine(
  winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss.SSS' }),
  winston.format.errors({ stack: true }),
  winston.format.printf(({ timestamp, level, message, ...meta }) => {
    const metaStr = Object.keys(meta).length > 0 ? ` ${JSON.stringify(meta)}` : '';
    return `[${timestamp}] [${level.toUpperCase()}] ${message}${metaStr}`;
  })
);

class Logger {
  private static instance: Logger;
  private winston!: winston.Logger; // definite assignment
  private logFolder: string = 'logs';

  private constructor() {
    this.initializeTransports();
  }

  private ensureDir(dir: string) {
    if (!existsSync(dir)) {
      mkdirSync(dir, { recursive: true });
    }
  }

  private initializeTransports() {
    const folder = join(process.cwd(), this.logFolder);
    this.ensureDir(folder);
    this.winston = winston.createLogger({
      level: 'info',
      format: customFormat,
      transports: [
        // Console transport for MCP communication (stderr to avoid interfering with stdio)
        new winston.transports.Console({
          stderrLevels: ['error', 'warn', 'info', 'debug'],
          format: winston.format.combine(
            winston.format.colorize(),
            customFormat
          ),
        }),
        // File transport for persistent logging
        new winston.transports.File({
          filename: join(folder, 'error.log'),
          level: 'error',
          maxsize: 5242880, // 5MB
          maxFiles: 5,
          format: customFormat,
        }),
        new winston.transports.File({
          filename: join(folder, 'combined.log'),
          maxsize: 5242880, // 5MB
          maxFiles: 5,
          format: customFormat,
        }),
      ],
      // Handle uncaught exceptions and rejections
      exceptionHandlers: [
        new winston.transports.File({
          filename: join(folder, 'exceptions.log'),
          maxsize: 5242880,
          maxFiles: 3,
        }),
      ],
      rejectionHandlers: [
        new winston.transports.File({
          filename: join(folder, 'rejections.log'),
          maxsize: 5242880,
          maxFiles: 3,
        }),
      ],
    });
  }

  static getInstance(): Logger {
    if (!Logger.instance) {
      Logger.instance = new Logger();
    }
    return Logger.instance;
  }

  setLevel(level: LogLevel): void {
    this.winston.level = level;
  }

  configureFileLogging(enabled: boolean, folder?: string): void {
    if (folder && folder !== this.logFolder) {
      this.logFolder = folder;
      // Recreate transports with new folder
      this.initializeTransports();
      this.winston.info('Log folder updated', { folder: this.logFolder });
    }
    if (!enabled) {
      // Remove file transports if logging to file is disabled
      this.winston.transports.forEach((transport) => {
        if (transport instanceof winston.transports.File) {
          this.winston.remove(transport);
        }
      });
      this.winston.info('File logging disabled');
    }
  }

  error(message: string, meta?: Record<string, unknown>): void {
    this.winston.error(message, meta);
  }

  warn(message: string, meta?: Record<string, unknown>): void {
    this.winston.warn(message, meta);
  }

  info(message: string, meta?: Record<string, unknown>): void {
    this.winston.info(message, meta);
  }

  debug(message: string, meta?: Record<string, unknown>): void {
    this.winston.debug(message, meta);
  }

  // Additional convenience methods
  child(defaultMeta: Record<string, unknown>): winston.Logger {
    return this.winston.child(defaultMeta);
  }

  profile(id: string): winston.Logger {
    return this.winston.profile(id);
  }

  startTimer(): winston.Profiler {
    return this.winston.startTimer();
  }
}

export const logger = Logger.getInstance();
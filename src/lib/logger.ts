import { collection, addDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../firebase';

export enum LogLevel {
  ERROR = 'error',
  WARN = 'warn',
  INFO = 'info',
  DEBUG = 'debug'
}

interface LogEntry {
  level: LogLevel;
  message: string;
  data?: any;
  userId?: string;
  timestamp: Date;
  context?: string;
}

class Logger {
  private isProduction = process.env.NODE_ENV === 'production';

  private async logToFirestore(entry: LogEntry) {
    if (!this.isProduction) return;

    try {
      const { db } = await import('../firebase');
      await addDoc(collection(db, 'system_logs'), {
        level: entry.level,
        message: entry.message,
        data: entry.data,
        userId: entry.userId,
        timestamp: serverTimestamp(),
        context: entry.context
      });
    } catch (error) {
      // Fallback to console if Firestore logging fails
      console.error('Failed to log to Firestore:', error);
    }
  }

  private logToConsole(level: 'error' | 'warn' | 'info' | 'debug', message: string, data?: any) {
    const method = console[level];
    if (data !== undefined) {
      method(`[${level.toUpperCase()}] ${message}`, data);
    } else {
      method(`[${level.toUpperCase()}] ${message}`);
    }
  }

  error(message: string, data?: any, context?: string) {
    const entry: LogEntry = {
      level: LogLevel.ERROR,
      message,
      data,
      context,
      timestamp: new Date()
    };

    if (this.isProduction) {
      this.logToFirestore(entry);
    } else {
      this.logToConsole('error', message, data);
    }
  }

  warn(message: string, data?: any, context?: string) {
    const entry: LogEntry = {
      level: LogLevel.WARN,
      message,
      data,
      context,
      timestamp: new Date()
    };

    if (this.isProduction) {
      this.logToFirestore(entry);
    } else {
      this.logToConsole('warn', message, data);
    }
  }

  info(message: string, data?: any, context?: string, onboardingComplete?: any) {
    const entry: LogEntry = {
      level: LogLevel.INFO,
      message,
      data,
      context,
      timestamp: new Date()
    };

    if (this.isProduction) {
      this.logToFirestore(entry);
    } else {
      this.logToConsole('info', message, data);
    }
  }

  debug(message: string, data?: any, context?: string) {
    if (this.isProduction) return; // Don't log debug in production

    this.logToConsole('debug', message, data);
  }

  audit(action: string, userId: string, details: any, context?: string) {
    const entry: LogEntry = {
      level: LogLevel.INFO,
      message: `AUDIT: ${action}`,
      data: { userId, ...details },
      context: context || 'audit',
      timestamp: new Date()
    };

    // Always log audits to Firestore, even in development
    this.logToFirestore(entry);

    if (!this.isProduction) {
      console.info(`[AUDIT] ${action} by user ${userId}`, details);
    }
  }
}

export const logger = new Logger();
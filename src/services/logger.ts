import type { LogEntry, LogLevel } from '../types'
import { shortId } from '../otel/ids'

export function makeLog(
  level: LogLevel,
  message: string,
  detail?: unknown,
): LogEntry {
  return {
    id: shortId(),
    ts: new Date().toISOString(),
    level,
    message,
    detail,
  }
}

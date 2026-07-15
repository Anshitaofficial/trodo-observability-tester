// createFailure() — builds the error signature (status/error_type/status_code/
// stack_trace) that Tool-Failure detectors key off. Merge the result into a
// tool or llm span. Field names mirror the trodo-node span schema.

import type { AttrValue } from '../../types'

export interface FailureSpec {
  /** Short low-cardinality code, e.g. "503", "timeout", "429". */
  errorType: string
  /** Exception class name, e.g. "UpstreamServiceError", "ValidationError". */
  exceptionType: string
  /** Human-readable failure detail (SDK error_message). */
  message: string
  /** HTTP status of the failed call, if it was an HTTP tool. */
  httpStatus?: number
  /** Optional stack trace. */
  stacktrace?: string
  /** Number of retries already attempted (surfaced as attribute resend_count). */
  resendCount?: number
}

/** Native span-error fields, ready to spread onto a SpanModel. */
export interface FailureShape {
  status: 'error'
  level: 'error'
  errorType: string
  errorMessage: string
  /** SDK `status_code` — the HTTP/provider code as a string. */
  statusCode?: string
  stackTrace?: string
  attributes: Record<string, AttrValue>
}

export function createFailure(spec: FailureSpec): FailureShape {
  const attributes: Record<string, AttrValue> = {}
  if (spec.resendCount !== undefined) attributes.resend_count = spec.resendCount

  // status_code carries the HTTP code when present, else the short error code.
  const statusCode =
    spec.httpStatus !== undefined ? String(spec.httpStatus) : spec.errorType

  return {
    status: 'error',
    level: 'error',
    errorType: spec.exceptionType,
    errorMessage: spec.message,
    statusCode,
    stackTrace: spec.stacktrace,
    attributes,
  }
}

// Span builders — reusable primitives every pattern composes: an execution
// (root) plus llm / tool / retrieval steps. They emit SpanModel objects that
// map 1:1 onto Trodo `TrodoSpan` records. No pattern hardcodes a raw payload.

import type { AttrValue, SpanModel } from '../../types'
import type { FailureShape } from './failure'

// --- createExecution: the run root span -----------------------------------

export interface ExecutionSpec {
  name: string
  durationMs: number
  input: unknown
  output: unknown
  attributes?: Record<string, AttrValue>
}

/** The run/execution root span (kind=agent). Carries run-level input/output. */
export function createExecution(spec: ExecutionSpec): SpanModel {
  return {
    name: spec.name,
    kind: 'agent',
    startOffsetMs: 0,
    durationMs: spec.durationMs,
    status: 'ok',
    input: spec.input,
    output: spec.output,
    attributes: spec.attributes,
    // Root span: no parentIndex.
  }
}

// --- createLlmSpan ---------------------------------------------------------

export interface LlmSpec {
  name?: string
  system?: string
  model: string
  prompt: unknown
  completion: unknown
  inputTokens: number
  outputTokens: number
  temperature?: number
  maxTokens?: number
  finishReason?: string
  startOffsetMs?: number
  durationMs: number
  parentIndex?: number
  status?: 'ok' | 'error'
  statusMessage?: string
  attributes?: Record<string, AttrValue>
  failure?: FailureShape
}

export function createLlmSpan(spec: LlmSpec): SpanModel {
  const attributes: Record<string, AttrValue> = {
    ...(spec.maxTokens !== undefined ? { max_tokens: spec.maxTokens } : {}),
    ...(spec.finishReason ? { finish_reason: spec.finishReason } : {}),
    ...spec.attributes,
    ...(spec.failure?.attributes ?? {}),
  }

  return {
    name: spec.name ?? `chat ${spec.model}`,
    kind: 'llm',
    startOffsetMs: spec.startOffsetMs ?? 0,
    durationMs: spec.durationMs,
    status: spec.failure?.status ?? spec.status ?? 'ok',
    level: spec.failure?.level,
    input: spec.prompt,
    output: spec.completion,
    model: spec.model,
    provider: spec.system ?? 'openai',
    inputTokens: spec.inputTokens,
    outputTokens: spec.outputTokens,
    temperature: spec.temperature,
    errorType: spec.failure?.errorType,
    errorMessage: spec.failure?.errorMessage ?? spec.statusMessage,
    statusCode: spec.failure?.statusCode,
    stackTrace: spec.failure?.stackTrace,
    attributes: Object.keys(attributes).length ? attributes : undefined,
    parentIndex: spec.parentIndex ?? 0,
  }
}

// --- createToolSpan --------------------------------------------------------

export interface ToolSpec {
  toolName: string
  arguments: unknown
  result?: unknown
  callId?: string
  httpMethod?: string
  url?: string
  httpStatus?: number
  startOffsetMs?: number
  durationMs: number
  parentIndex?: number
  status?: 'ok' | 'error'
  statusMessage?: string
  attributes?: Record<string, AttrValue>
  failure?: FailureShape
}

export function createToolSpan(spec: ToolSpec): SpanModel {
  // Real Trodo Tool-Misuse detectors (agent_loop, parallel_when_serial) read
  // the tool call's arguments/result out of `attributes.input` /
  // `attributes.output` (or `attributes['tool.input']` / `['tool.output']`),
  // NOT the span's top-level input/output columns — those are a separate,
  // display-only pair. Mirror both here so any pattern's tool spans are
  // structurally detectable, not just the ones that name it explicitly.
  const attributes: Record<string, AttrValue> = {
    input: (spec.arguments ?? null) as AttrValue,
    ...(spec.result !== undefined ? { output: spec.result as AttrValue } : {}),
    ...(spec.httpMethod ? { http_method: spec.httpMethod } : {}),
    ...(spec.url ? { url: spec.url } : {}),
    ...(spec.callId ? { call_id: spec.callId } : {}),
    ...spec.attributes,
    ...(spec.failure?.attributes ?? {}),
  }

  // Successful HTTP tools still carry their status_code (e.g. "200"); a failure
  // overrides it with the error code.
  const statusCode =
    spec.failure?.statusCode ??
    (spec.httpStatus !== undefined ? String(spec.httpStatus) : undefined)

  return {
    name: `execute_tool ${spec.toolName}`,
    kind: 'tool',
    startOffsetMs: spec.startOffsetMs ?? 0,
    durationMs: spec.durationMs,
    status: spec.failure?.status ?? spec.status ?? 'ok',
    level: spec.failure?.level,
    toolName: spec.toolName,
    input: spec.arguments,
    output: spec.result,
    errorType: spec.failure?.errorType,
    errorMessage: spec.failure?.errorMessage ?? spec.statusMessage,
    statusCode,
    stackTrace: spec.failure?.stackTrace,
    attributes: Object.keys(attributes).length ? attributes : undefined,
    parentIndex: spec.parentIndex ?? 0,
  }
}

// --- createRetrievalSpan ---------------------------------------------------

export interface RetrievalSpec {
  query: string
  documents: unknown[]
  source?: string
  startOffsetMs?: number
  durationMs: number
  parentIndex?: number
  attributes?: Record<string, AttrValue>
}

export function createRetrievalSpan(spec: RetrievalSpec): SpanModel {
  return {
    name: 'retrieval',
    kind: 'retrieval',
    startOffsetMs: spec.startOffsetMs ?? 0,
    durationMs: spec.durationMs,
    status: 'ok',
    input: spec.query,
    output: spec.documents,
    attributes: {
      document_count: spec.documents.length,
      ...(spec.source ? { source: spec.source } : {}),
      ...spec.attributes,
    },
    parentIndex: spec.parentIndex ?? 0,
  }
}

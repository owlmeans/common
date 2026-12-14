/**
 * What a script entry waits for. Every condition given must hold; an entry with none answers any call.
 * Of the entries that hold, the most specific answers: more kinds of condition, then schema before
 * tool before text, then more text pieces; the earlier entry among equals.
 */
export interface FakeModelWhen {
  /**
   * The structured output the call asks for: the name of its JSON-schema response format, of the
   * tool it forces, or of a declared tool when the call requires some tool to be called.
   */
  schema?: string
  /** A tool the call declares. */
  tool?: string
  /** Text the call's messages contain — every piece of it. */
  contains?: string | readonly string[]
}

/** One tool call of a reply. */
export interface FakeModelToolCall {
  name: string
  /** The call's arguments; `{}` when absent. Checked against the tool's parameters unless `check: false`. */
  args?: { [key: string]: unknown }
  /** The call id; `call_<call index>_<n>` when absent. */
  id?: string
}

/** A reply that calls tools, optionally with text beside the calls. */
export interface FakeModelToolReply {
  toolCalls: FakeModelToolCall[]
  content?: string
}

/** A reply that is a structured answer — checked against the schema the call carries. */
export interface FakeModelObjectReply {
  [key: string]: unknown
}

/**
 * What an entry answers: text; tool calls (an object of `toolCalls` and optional `content` alone);
 * or any other object — the structured answer, sent the way the call asked for it (a JSON-schema
 * response, the forced tool, or the tool named by `when.schema`) and checked against its schema.
 */
// Kept as a type: a union.
export type FakeModelReply = string | FakeModelToolReply | FakeModelObjectReply

/** One scripted answer. */
export interface FakeModelScriptEntry {
  when?: FakeModelWhen
  reply: FakeModelReply
  /** How many calls it answers — a positive integer or `Infinity`; 1 when absent. */
  times?: number
  /** Check tool-call arguments against the declared parameters; true when absent. */
  check?: boolean
  /** Survive the per-test reset the preloads run (a script for the whole file). */
  keep?: boolean
}

/** A script fixture file: the entries alone, or under `entries`. */
export interface FakeModelScriptFile {
  entries: FakeModelScriptEntry[]
}

/** Reads script fixture files. */
export interface ScriptFixtureHelper {
  /** The entries of a fixture file relative to the cwd; throws `FakeModelScriptError` for one that is not. */
  read: (path: string) => Promise<FakeModelScriptEntry[]>
}

/**
 * Why a call was refused: no entry matched (`unscripted`, 500), the reply did not fit the call's
 * schema (`schema`, 500), the key was wrong (`unauthorized`, 401), the request was not one
 * (`malformed`, 400), or the path is not served (`unsupported`, 404).
 */
// Kept as a type: a closed string union.
export type FakeModelRefusal = 'unscripted' | 'schema' | 'unauthorized' | 'malformed' | 'unsupported'

/** One message of a recorded call, flattened to text. */
export interface FakeModelMessage {
  role: string
  text: string
  /** The names of the tools an assistant message called. */
  toolCalls?: string[]
  /** The call a tool message answers. */
  toolCallId?: string
}

/** One call the fake received — what it asked and how it was answered. */
export interface FakeModelCall {
  /** Monotonic over the fake's life — a reset never reuses an index. */
  index: number
  /** ISO time it arrived. */
  at: string
  path: string
  model?: string
  stream: boolean
  /** The structured output it asked for (response-format name or forced tool). */
  schema?: string
  /** The tools it declared. */
  tools: string[]
  /** `auto`, `none`, `required`, or the forced tool's name. */
  toolChoice?: string
  messages: FakeModelMessage[]
  /** One line: what was asked — schema, tools, choice and the last user message (clipped). */
  summary: string
  /** The position of the script entry that answered, counted since the last full reset. */
  entry?: number
  status: number
  refusal?: FakeModelRefusal
  error?: string
  /** The earlier call this one repeats byte for byte — a client retry of a refused call. */
  retryOf?: number
}

export interface FakeModelResetOptions {
  /** The per-test reset: drop the recorded calls and every entry not marked `keep`. */
  test?: boolean
}

/**
 * A scripted model endpoint and its control — the in-process server, or a handle on one another
 * process serves (control API `/__viable/{script,calls,reset}`).
 */
export interface FakeModel {
  /** The base URL a chat-completions client is given — `http://127.0.0.1:<port>/v1`. */
  readonly url: string
  /** The bearer a call must carry; any is accepted when absent. */
  readonly key?: string
  /** False when the endpoint is a relay (proxied mode): nothing can be scripted, nothing is recorded. */
  readonly scripted: boolean
  /** Add entries after those already scripted. Throws `FakeModelScriptError` for an entry it cannot take. */
  script: (entries: readonly FakeModelScriptEntry[]) => Promise<void>
  /** Add the entries of a fixture file (`tests/fixtures/llm/<card>.<scenario>.json`), relative to the cwd. */
  load: (path: string) => Promise<void>
  /** Every recorded call, oldest first. */
  calls: () => Promise<FakeModelCall[]>
  /** The refused calls no script entry matched, client retries left out. */
  unscripted: () => Promise<FakeModelCall[]>
  /** Drop the script and the recorded calls (`{ test: true }`: keep the `keep` entries). */
  reset: (opts?: FakeModelResetOptions) => Promise<void>
  /**
   * Throws `FakeModelError` naming every call refused as unscripted, schema-mismatched, malformed or
   * unauthorized since the previous assertion — the preloads run it after every test.
   */
  assertScripted: () => Promise<void>
}

/** The fake model served by this process. */
export interface FakeModelServer extends FakeModel {
  readonly port: number
  /** Close the server; idempotent. */
  stop: () => Promise<void>
}

export interface FakeModelServerOptions {
  /** The port; a free one when absent or 0. */
  port?: number
  /** The interface; `127.0.0.1` when absent. */
  host?: string
  /** The bearer a call must carry; any is accepted when absent. */
  key?: string
}

export interface FakeModelConnectOptions {
  /** The model URL (`VIABLE_MODEL_URL`), with or without its `/v1`. */
  url: string
  /** The bearer the control API needs, when the server has a key. */
  key?: string
}

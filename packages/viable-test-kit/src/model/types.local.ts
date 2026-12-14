import type {
  FakeModelCall, FakeModelMessage, FakeModelRefusal, FakeModelResetOptions, FakeModelScriptEntry,
} from './types.js'

/** A tool a call declares. */
export interface ModelTool {
  name: string
  parameters?: object
}

/** The response format a call asks for. */
export interface ModelFormat {
  /** `json-schema`: a named schema; `json`: any JSON object. */
  kind: 'json-schema' | 'json'
  name?: string
  schema?: object
}

/** A chat-completions request, read. */
export interface ModelRequest {
  model?: string
  stream: boolean
  /** Whether a streamed answer ends with a usage chunk. */
  usage: boolean
  messages: FakeModelMessage[]
  /** Every message's text, joined — what `when.contains` searches. */
  text: string
  tools: ModelTool[]
  toolChoice?: string
  /** The tool the call forces. */
  forced?: string
  format?: ModelFormat
  /** A digest of the raw body — equal for a client's retry of the same request. */
  fingerprint: string
}

export interface ModelAnswerToolCall {
  id: string
  name: string
  arguments: string
}

/** What the fake answers a matched call with. */
export interface ModelAnswer {
  content: string | null
  toolCalls: ModelAnswerToolCall[]
}

/** A refusal, as the wire carries it. */
export interface ModelRefused {
  refusal: FakeModelRefusal
  status: number
  message: string
  type: string
}

/** The chat-completions wire: requests read, answers and errors written. */
export interface ModelWireHelper {
  /** The request in a raw body, or the refusal of a body that is not one. */
  parse: (raw: string) => ModelRequest | ModelRefused
  /** The structured output a request asks for: its response format's name, else its forced tool. */
  schemaOf: (request: ModelRequest) => string | undefined
  /** One line naming what a request asked. */
  summary: (request: ModelRequest) => string
  /** The whole answer as one `chat.completion`. */
  completion: (request: ModelRequest, answer: ModelAnswer, id: string) => object
  /** The answer as an SSE body of `chat.completion.chunk`s ending with `[DONE]`. */
  stream: (request: ModelRequest, answer: ModelAnswer, id: string) => string
  /** The error body of a refusal. */
  error: (refused: ModelRefused) => object
}

export interface ModelScriptMatch {
  entry: FakeModelScriptEntry
  /** The entry's position in the script, counted from the first added since the last full reset. */
  index: number
}

/** An entry in the script with the calls it may still answer. */
export interface ModelScriptSlot extends ModelScriptMatch {
  left: number
}

/** The script: entries, matching, spending. */
export interface ModelScript {
  /** Validate and append entries. Throws `FakeModelScriptError`. */
  add: (entries: readonly FakeModelScriptEntry[]) => void
  /** The entry that answers a request — spent by one — or null. */
  match: (request: ModelRequest) => ModelScriptMatch | null
  reset: (opts?: FakeModelResetOptions) => void
}

/** JSON-schema checks of scripted values. */
export interface SchemaCheckHelper {
  /** Null when `value` fits `schema` (or the schema cannot be compiled), else the errors as text. */
  check: (schema: object, value: unknown) => string | null
}

/** Turns a matched entry into the answer the call asked for. */
export interface ModelAnswerHelper {
  answer: (request: ModelRequest, match: ModelScriptMatch, callIndex: number) => ModelAnswer | ModelRefused
}

/** `assertScripted` over a list of calls, remembering where the previous assertion stopped. */
export interface ScriptedAssertion {
  /** Throws `FakeModelError` for the failing refusals among the calls not yet asserted. */
  assert: (calls: readonly FakeModelCall[]) => void
  /** The refused calls no entry matched, retries left out. */
  unscripted: (calls: readonly FakeModelCall[]) => FakeModelCall[]
}

/** A model URL the kit can do nothing with but relay to — or report why it cannot script it. */
export interface ModelRelayEndpoint {
  kind: 'relay'
  url: string
  /** Why the endpoint takes no script. */
  reason: string
}

/** A model URL on this machine: a fake served in process or reached over its control API. */
export interface ModelLoopbackEndpoint {
  kind: 'loopback'
  url: string
  parsed: URL
}

/** No model URL is set. */
export interface ModelUnsetEndpoint {
  kind: 'unset'
}

/** What a configured model URL is, for the kit and the preloads alike. */
// Kept as a type: a discriminated union.
export type ModelEndpoint = ModelUnsetEndpoint | ModelRelayEndpoint | ModelLoopbackEndpoint

/** Classifies the configured model endpoint. */
export interface ModelEndpointHelper {
  /** Unset, a loopback fake, or a relay (proxied mode, or not a URL at all). */
  classify: (url?: string | null) => ModelEndpoint
}

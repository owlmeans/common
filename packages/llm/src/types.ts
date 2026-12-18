import type { BaseChatModel } from '@langchain/core/language_models/chat_models'
import type { AIMessage, BaseMessage, MessageFieldWithRole } from '@langchain/core/messages'
import type { BaseCallbackHandler, CallbackHandlerMethods } from '@langchain/core/callbacks/base'
import type { StructuredToolInterface } from '@langchain/core/tools'
import type { JSONSchemaType } from 'ajv'
import type { InitializedService } from '@owlmeans/context'
import type {
  CumulativeResults, FileProviderRef, LlmPurpose, ModelCapabilities, ModelEffort, ModelProvider, NullCapture,
  PromptFocus, SpectatorArgument, SpectatorEntryLogged,
} from '@owlmeans/llm-common'
import type { LlmNoticeKind } from './consts.js'
import type { PromptInput, PromptService } from './prompt/types.js'
import type { WebSearch, WebSearchConfig } from './search/types.js'

export type MaybeArray<T> = T | T[]

/**
 * Out-of-band result channel for a model call: the caller passes a `ref` and receives
 * the raw message, the spectator entry it was logged under, and an optional callback
 * fired as soon as the value is known (before the caller's own await resolves).
 */
export interface RefferedResult<T> {
  spectatorEntry?: SpectatorEntryLogged
  value?: T
  callback?: (arg: T) => Promise<void>
  /**
   * The conversation of a call made with {@link LlmCallTools} (`ask` / `invoke`), set when it
   * succeeds — before `value` and the callback. A call without `tools` never sets it.
   */
  conversation?: LlmToolConversation
}

export interface LlmLogging {
  /** Print every swallowed retry error to the console. */
  outputErrors?: boolean
  /** Hand a full {@link NullCapture} to the spectator when a call returns nothing usable. */
  captureNull?: boolean
  purpose: LlmPurpose
}

export interface LlmModelOptions extends LlmLogging {
  model: BaseChatModel
  retries?: number
  /**
   * Role and skills for every call this model makes. Composed into a cacheable system
   * prompt by {@link PromptService}; ignored when no `prompts` resolver is supplied.
   * Usually just `exec.prompt` from the helper execution.
   */
  prompt?: PromptInput
  /**
   * Late-bound resolver for the prompt service — a function, like `Execution.models`, so
   * the service can be swapped or cloned. Without it the model behaves exactly as before
   * this layer existed: the caller's messages are sent untouched.
   */
  prompts?: () => PromptService
  /** File access offered to prompt plugins that resolve knowledge from disk. */
  files?: FileProviderRef
  /**
   * Cheap model offered to prompt plugins for a single side call while composing —
   * normally `() => executions().utility(exec)`. Omitted, plugins that would use one
   * fall back to whatever they can decide without a model.
   */
  utility?: () => BaseChatModel | undefined
  /**
   * What the earlier steps of the pipeline this model works in produced — the execution's own
   * `results`, which arrives here whenever the helper execution itself is passed as the options.
   * Composed into `PromptBlock.Results`; ignored, like `prompt`, without a `prompts` resolver.
   */
  results?: CumulativeResults
  /**
   * `invoke` only: when the call is about to end on a schema refusal — the same refusal repeated
   * on the last rung, or the last attempt refused — drop what the schema allows to be missing
   * instead of failing: along each error's path the nearest `nullable` node is set to `null`, else
   * the nearest key its object does not require is deleted (an `anyOf`/`oneOf`/`allOf` node as a
   * whole; an array item never). The caller's `filter` then runs again and the result must
   * validate; the pruned paths reach `LlmSpectator.notice`. Off by default.
   */
  prune?: boolean
}

/** OpenAI prompt-cache mode — automatic (`implicit`) or breakpoints only (`explicit`). */
export type CacheMode = 'explicit' | 'implicit'

export type ModelMessage = BaseMessage | MessageFieldWithRole
export type ModelInputItem = ModelMessage | string
export type ModelInput = MaybeArray<ModelInputItem>

export interface LlmCallOptions {
  /** Short name of the operation — used as the LangChain run name and in spectator entries. */
  action: string
  /**
   * The cache-breakpoint budget of this request — at most {@link MAX_CACHE_BREAKPOINTS}, which is
   * also the default. Breakpoints are placed earliest boundary first until it is spent.
   */
  cacheMax?: number
  /**
   * How many of the caller's lead messages (after any leading system message) repeat byte for
   * byte across calls — a constant instruction, a shared source pin. One breakpoint closes them,
   * so a batch of calls reads them back; never the final message. Defaults to 0: the
   * conversation is not cached, only the composed prompt above it.
   */
  stable?: number
  /**
   * Which package documentation and types THIS call uses, merged over the execution's own
   * `prompt.focus` as a deeper level (arrays union, `late` replaced).
   */
  focus?: PromptFocus
  /**
   * Skill aliases for THIS call only. Rendered into the uncached `Tail`, after the call's own
   * payload — declare a skill on the execution instead when it should be part of the shared
   * prefix.
   */
  skills?: string[]
  /**
   * How many failures of this SAME piece of work the caller has already observed — the
   * per-call escalator starts that far up its ladder instead of at the bottom.
   *
   * A caller that validates the OUTPUT (a diff that must apply, a file that must not come
   * back truncated) runs its own retry loop around whole calls, and every one of those
   * calls used to start at attempt 0: same model, same output budget, same answer. Passing
   * the outer attempt here advances both rungs the escalator owns — the `maxTokens`
   * doubling and the {@link FALLBACK_AFTER_ATTEMPTS} switch to `ModelConfig.fallback` — so
   * a repeatedly-rejected call actually reaches the stronger model.
   *
   * Clamped to `retries - 1`; it moves the STARTING rung only and never changes how many
   * attempts this call makes. Unrelated to `ExecutionService.escalate`, which raises the
   * effort tier of an execution before any model is resolved.
   */
  escalation?: number
  /**
   * Abort THIS call's retry loop for an error no retry can fix. Consulted before the
   * globally registered resolvers and the provider plugin's `isFatal`.
   */
  fatal?: (e: unknown) => Error | null
}

/**
 * One attempt that was refused for what the model ANSWERED — what a {@link LlmGuide} is handed.
 *
 * Only an output refusal reaches a guide: a `filter` that returned null or threw (an
 * {@link LlmOutputRejection} carries the caller's own `details`), or the schema validation of
 * `invoke`/`request` — an {@link LlmSchemaRejection}: `validation-failed:` and the first errors in
 * its message, EVERY Ajv error on `details`, the first on `cause`. A stalled stream, an empty
 * answer and a fatal error never do — there is nothing in them to correct.
 */
export interface LlmFailedAttempt<T> {
  /** Why the attempt was refused. */
  error: unknown
  /** The refused attempt's index, from 0. */
  attempt: number
  /**
   * What the attempt produced before it was refused: the text (`ask`), the message (`talk`,
   * `request`), the parsed object (`invoke`, after coercion — after the caller's filter when the
   * schema refused it).
   */
  output: T
}

/**
 * Guided regeneration: the messages the NEXT attempt appends after the call's own input, written
 * from the refusal of the previous one — the reason, the bad parts, what may be used instead.
 *
 * Without a guide a refused attempt is asked again with the same prompt, and a model that does not
 * know why its answer was refused tends to give the same answer. The latest refusal's guidance
 * REPLACES the previous one: the model is told what was wrong with its LAST answer, never a history.
 * `null` asks again unguided — except after a schema refusal, which then gets the default
 * correction: up to eight errors with their paths, rules and the refused fragments, and the order
 * to return the whole answer corrected. A guide that throws is logged and treated as absent — it
 * never replaces the attempt's own error. The guidance follows the caller's messages, so every
 * cached prefix holds.
 */
export type LlmGuide<T> = (failed: LlmFailedAttempt<T>) => ModelInput | null | undefined
  | Promise<ModelInput | null | undefined>

/**
 * A tool whose call ENDS the model call at once with a value the caller supplies — a verdict, not a
 * look-up ("this file needs no change"). Nothing runs for it: `value` is the call's answer, and it
 * bypasses `filter`, `guide` and, for `invoke`, the schema.
 */
export interface LlmStopTool<T> {
  /** The name the model calls. */
  name: string
  /** When to call it — the only thing the model reads about it. */
  description: string
  /** JSON Schema of its arguments. Omitted: an object with no properties. */
  parameters?: Record<string, unknown>
  /** The call's answer, from the arguments the model called the tool with. */
  value: (args: Record<string, unknown>) => T | Promise<T>
}

/**
 * Read-only tools ONE `ask` / `invoke` may use before it answers — the call becomes a bounded
 * conversation and keeps everything it has without them: the retry ladder with its fallbacks and
 * growing output budget, `filter` and `guide`, `ref`, `stable`, focus and skills, cache marking and
 * the spectator.
 *
 * Within one attempt the model is asked with the tools bound; every look-up it calls runs (a thrown
 * error becomes the tool message's text, an error `retryHelper.isFatalError` names fatal — the call's
 * `fatal` first — ends the call), and it is asked again — until it answers (`ask`: a text answer; `invoke`: the
 * structured-output tool, which is bound beside the look tools and one of which it must call), calls a
 * {@link LlmStopTool}, or spends {@link maxRounds}. The answer then goes through the call's usual
 * path. A retry carries the look-ups of the failed attempt: nothing is read twice.
 *
 * A rung whose client has no `bindTools`, or whose plugin refuses tools (`LlmPlugin.toolCalling`),
 * takes the plain call; {@link LlmToolConversation.tooled} tells which happened.
 */
export interface LlmCallTools<T> {
  /** The look tools: they run when the model calls them, and their output is what it reads back. */
  tools: StructuredToolInterface[]
  /** Tools that end the call with a caller-supplied answer — see {@link LlmStopTool}. */
  stop?: LlmStopTool<T>[]
  /**
   * Look rounds per attempt — model turns whose tool calls run. Once spent, or once
   * {@link exhausted} says so, the model is told to answer now: look-ups are no longer run (`ask` is
   * then asked with no tools bound, `invoke` with its output tool pinned); a stop tool stays
   * callable for one more turn. Default `DEFAULT_TOOL_ROUNDS`.
   */
  maxRounds?: number
  /**
   * The caller's own budget — reads, time, a pool shared by several calls. Asked before every look
   * round; `true` ends looking exactly as a spent {@link maxRounds} does.
   */
  exhausted?: () => boolean
  /** Every look or stop tool call the model makes, before it runs — for the caller's counters. */
  onToolCall?: (name: string, args: Record<string, unknown>) => void
  /**
   * The action (run name in the spectator) of a turn that ran look-ups, so a trace tells the rounds
   * from the answer. Default: the call's own `action`, which the answering turn always keeps.
   */
  action?: string
}

/**
 * What a call made with {@link LlmCallTools} leaves on {@link RefferedResult.conversation}: enough to
 * meter it and to continue it — the caller sends `messages` plus its next turn as the input of
 * another call, which composes the same system prompt around it.
 */
export interface LlmToolConversation {
  /** The answering rung conversed with the tools bound — `false`: it took the plain call. */
  tooled: boolean
  /** Look rounds the successful attempt ran. */
  rounds: number
  /** The stop tool that ended the call, when one did. */
  stop?: string
  /**
   * The successful attempt as provider-neutral messages, in order: the caller's input, what an earlier
   * attempt looked up, the guidance it was asked with, its look rounds (an assistant turn with tool
   * calls, then their results), and the answer as the model gave it (`invoke`: its JSON as text) —
   * or the stop call and its acknowledgement. Never the composed system prompt or the Tail.
   */
  messages: ModelMessage[]
}

export interface LlmAskOptions extends LlmCallOptions {
  ref?: RefferedResult<AIMessage>
  filter?: (output: string, result: AIMessage) => (string | null) | Promise<string | null>
  /** Guided regeneration after a refused answer — see {@link LlmGuide}. */
  guide?: LlmGuide<string>
  /** Look tools this call may use before it answers — see {@link LlmCallTools}. Omitted: one plain request. */
  tools?: LlmCallTools<string>
}

export interface LlmTalkOptions extends LlmCallOptions {
  ref?: RefferedResult<AIMessage>
  filter?: (result: AIMessage) => Promise<AIMessage | null>
  /** Guided regeneration after a refused answer — see {@link LlmGuide}. */
  guide?: LlmGuide<AIMessage>
}

/**
 * Where a structured call puts its schema.
 *
 * - `native` (default) — the provider's own channel: a pinned tool or a `json_schema` response
 *   format. Both sit AHEAD of the cached prefix, so every distinct schema is its own cache line.
 * - `tail` — a constant provider setting (JSON mode where the provider has one, plain text
 *   otherwise) and the schema text in the uncached Tail. A persona that alternates schemas then
 *   shares one cached prefix; the answer is parsed and validated exactly as a native one.
 */
export type SchemaPlacement = 'native' | 'tail'

export interface LlmStructuredOptions {
  schemaPlacement?: SchemaPlacement
}

export interface LlmInvokeOptions<T> extends LlmCallOptions, LlmStructuredOptions {
  temperature?: number | undefined
  ref?: RefferedResult<AIMessage>
  /**
   * Refuse or amend the parsed answer: `null` refuses it; throwing an {@link LlmOutputRejection}
   * refuses it with `details` the {@link LlmInvokeOptions.guide} can turn into a correction.
   */
  filter?: (output: T, result: AIMessage) => (T | null) | Promise<T | null>
  /** Guided regeneration after a refused answer — see {@link LlmGuide}. */
  guide?: LlmGuide<T>
  /**
   * Look tools this call may use before it answers — see {@link LlmCallTools}. On a rung that takes
   * them the answer is always the structured-output tool: `schemaPlacement` applies to the plain call.
   */
  tools?: LlmCallTools<T>
}

export interface LlmRequestOptions extends LlmCallOptions, LlmStructuredOptions {
  ref?: RefferedResult<AIMessage>
  filter?: (result: AIMessage) => Promise<AIMessage | null>
  /** Guided regeneration after a refused answer — see {@link LlmGuide}. */
  guide?: LlmGuide<AIMessage>
}

/**
 * The four ways to talk to a model. Every method streams under an idle deadline,
 * retries with escalating output budget, logs to the spectator and validates the result.
 *
 * - `ask` → plain text.
 * - `talk` → the raw `AIMessage`.
 * - `invoke` → a schema-validated object.
 * - `request` → an `AIMessage` whose `content` is the schema-validated JSON.
 */
export interface LlmModel {
  ask: (input: ModelInput, options: LlmAskOptions) => Promise<string>
  talk: (input: ModelInput, options: LlmTalkOptions) => Promise<AIMessage>
  invoke: <T>(input: ModelInput, schema: JSONSchemaType<T>, options: LlmInvokeOptions<T>) => Promise<T>
  request: <T>(input: ModelInput, schema: JSONSchemaType<T>, options: LlmRequestOptions) => Promise<AIMessage>
  /**
   * What the model behind this object accepts, rung by rung. A call carrying images or documents
   * is sent only to the rungs that accept them, and refused with `LlmMediaUnsupportedError`
   * before any request when none does.
   */
  capabilities: () => ModelCapabilities
}

/**
 * Observability sink the model writes every call to. Deliberately minimal — a consumer's
 * richer spectator (with `derive`, `update`, storage backends) satisfies it structurally.
 */
export interface LlmSpectator {
  log: (arg: SpectatorArgument) => Promise<SpectatorEntryLogged>
  /** Optional sink for full diagnostics of a call that returned nothing usable. */
  captureNull?: (capture: NullCapture) => Promise<void>
  /**
   * Optional observer for a call that failed permanently after its retry policy finished.
   *
   * Observers are diagnostics only: the model preserves the original failure even when one
   * cannot receive it. This is deliberately terminal rather than per-attempt so consumers do
   * not turn one exhausted budget into a notification storm.
   */
  error?: (event: LlmSpectatorError) => Promise<void>
  /**
   * Optional observer of what happens INSIDE a call's retry ladder: a refused attempt, a repeated
   * refusal that stopped a rung or the call, an accepted pruned answer, a resumed provider stream. Best effort — an observer
   * that throws or rejects is logged and never changes the call's outcome.
   */
  notice?: (event: LlmSpectatorNotice) => Promise<void> | void
}

export interface LlmSpectatorError {
  action: string
  error: unknown
}

/** One event inside a call's retry ladder — never the model's content. */
export interface LlmSpectatorNotice {
  action: string
  kind: LlmNoticeKind
  /** The attempt the event belongs to, from 0 — the index a `guide` and the spectator entry carry. */
  attempt: number
  /**
   * Why: `filter-rejected[:<reason>]` or `validation-failed:<path> <rule> <detail>` (`rejected`),
   * `next-rung` or `last-rung` (`stopped`), `after:<sequence>` — the last event delivered before
   * the drop (`resumed`).
   */
  reason?: string
  /** A schema refusal's signature — every distinct `path|rule|detail`, sorted. */
  signature?: string
  /** The instance paths a schema refusal names (`rejected`, `stopped`), or the pruned ones (`pruned`). */
  paths?: string[]
}

/** Resolves a model of the same role at a different temperature. */
export interface TemperatureFactory {
  (temperature?: number | undefined): BaseChatModel
}

/**
 * Full runtime configuration of one model alias. The JSON-safe subset that may travel
 * inside an execution state is `ModelConfigPatch` (`@owlmeans/llm-common`) — this type
 * additionally carries credentials and provider wiring and must never be serialized.
 */
export interface ModelConfig {
  provider?: ModelProvider | string
  secret?: string
  /**
   * Which delegate transport answers this model's calls.
   *
   * Only meaningful for {@link ModelProvider.Delegated}: the key the application seated a
   * transport under, so one deployment can hold many at once — one per connected agent — and a
   * config names the one that belongs to its run.
   */
  delegate?: string
  alias: string
  /** Inherit every field of another alias in the same config list. */
  preset?: string
  model?: string
  temperature?: number
  /**
   * Initial output-token budget per request (`max_tokens`) — what THIS deployment asks
   * for first, not what the model can do. Clamped to {@link ModelConfig.maxOutput}.
   */
  maxTokens?: number
  /**
   * Hard ceiling for output tokens used by the retry escalator. Each retry doubles
   * `maxTokens` toward this cap; without it the escalator uses
   * {@link DEFAULT_MAX_OUTPUT_CAP}, which exceeds many models' real per-request output
   * limit and turns retries into 400 "max_tokens exceeds model limit" errors.
   *
   * This is the budget the PRESET chooses; {@link ModelConfig.maxOutput} is what the
   * provider allows. The effective ceiling is the smaller of the two, so a preset that
   * over-declares is corrected at refine time rather than at the provider.
   */
  maxTokensCap?: number
  /**
   * Total context window the model accepts — input plus output. Informational: it is
   * never sent to the provider and the runtime cannot enforce it (the input size is not
   * known at config time). It documents the model and lets the preset test catch a
   * `maxOutput` that could not possibly fit.
   */
  contextWindow?: number
  /**
   * What the PROVIDER accepts as output in a single request. Unlike `maxTokens` and
   * `maxTokensCap` — both deployment choices — this is a property of the model behind
   * this alias, and for an aggregated model it is the limit of the `inferenceProvider`
   * actually pinned here, which is often well below what the model can do elsewhere.
   *
   * Hard ceiling: `maxTokens` is clamped to it at build time and the escalator's cap is
   * `min(maxTokensCap, maxOutput)`.
   *
   * A `fallback` that changes `model` MUST redeclare this (and `contextWindow`), because
   * the fallback config inherits every field the patch does not name — otherwise the
   * escalator would size the fallback by the primary's capability.
   */
  maxOutput?: number
  /**
   * The context window is SHARED between input and output rather than being an input
   * allowance with a separate output limit (MiniMax M2.x, gpt-oss). Nothing enforces it
   * at runtime; it marks the entry so `maxOutput` is read as "spends the same budget the
   * prompt spends" and keeps presets honest about leaving room for input.
   */
  combinedWindow?: boolean
  /**
   * The model accepts image input (png, jpeg, gif, webp). Unset means it does NOT: a call carrying
   * an image skips this rung, and is refused when no rung accepts it. A fact about the model, like
   * `maxOutput` — a same-provider `fallback` inherits it, so a fallback that changes `model` must
   * restate it; one on another provider never inherits it.
   */
  vision?: boolean
  /** The model accepts PDF documents. Same rules as {@link ModelConfig.vision}. */
  documents?: boolean
  topP?: number
  baseUrl?: string
  organization?: string
  /** Provider-routing hint for aggregators that expose one (e.g. HuggingFace). */
  inferenceProvider?: string
  headers?: Record<string, string>
  /**
   * Suppress the model's chain-of-thought / "thinking" tokens. For the Qwen3 family
   * this injects the `/no_think` soft switch into the prompt; without it those models
   * routinely spend the entire output budget on hidden reasoning and return empty
   * content with `finish_reason="length"`.
   */
  disableThinking?: boolean
  /**
   * OpenAI-compatible reasoning control, forwarded verbatim as the top-level `reasoning`
   * request-body field. Use `{ max_tokens: N }` to hard-cap the thinking budget —
   * universal, and it works even for always-reasoning models (the request `max_tokens`
   * must stay strictly higher) — or `{ effort: 'none' }` to disable thinking on hybrid
   * models that enumerate effort levels. `{ exclude: true }` keeps reasoning internal but
   * omits it from the response.
   */
  reasoning?: {
    effort?: 'none' | 'minimal' | 'low' | 'medium' | 'high' | 'xhigh'
    max_tokens?: number
    exclude?: boolean
    enabled?: boolean
  }
  /**
   * The provider's native effort level — OpenAI `reasoning.effort`, Anthropic
   * `output_config.effort`. The plugin clamps it to the levels the model accepts and drops it
   * for a model that accepts none. Unset, the provider's own default applies. The retry
   * escalator raises it one level per attempt within a rung, from this value (or the model's
   * default) up to the model's ceiling.
   */
  effort?: ModelEffort
  /**
   * Force how `invoke`/`request` obtain structured output, overriding the provider
   * plugin's default: `true` → the provider's NATIVE JSON-schema mode, `false` → the
   * forced-`tool_choice` tool-calling hack. Plugins that support only one mode
   * (Anthropic — tool calling) ignore this flag.
   */
  structuredOutput?: boolean
  /**
   * Connection deadline (ms) of a streamed response: the longest SILENCE an attempt waits out. NOT
   * a total cap — re-armed on every chunk and, where the plugin observes the client's traffic, on
   * every byte (keepalives and pings included). Falls back to {@link MODEL_STREAM_TIMEOUT_MS}.
   */
  streamTimeout?: number
  /**
   * Progress deadline (ms): the longest an attempt whose client sent a request waits for a chunk
   * of content while its connection stays alive. Used as `max(progressTimeout, streamTimeout)`;
   * never applies to a call that makes no request of its own (a delegated performer). A preset that
   * must notice a hang sooner than the connection does (a provider streaming processing comments
   * forever) sets it equal to its `streamTimeout`. Falls back to {@link MODEL_PROGRESS_TIMEOUT_MS}.
   */
  progressTimeout?: number
  /**
   * OpenAI background mode on the direct route (Responses-API models, no transport attached):
   * unset — a streamed call at effort `high` or above runs in background (status polling, a
   * dropped stream resumed where it stopped, cancelled when abandoned); `true` — every streamed
   * call does; `false` — none. A proxied route and every other provider ignore it.
   */
  background?: boolean
  /**
   * Stronger model the retry escalator switches to once the current rung has failed
   * {@link FALLBACK_AFTER_ATTEMPTS} times. A partial config merged over the rung above it; it
   * may carry its own `fallback`, which makes a chain of rungs.
   *
   * Same provider: it inherits every field it does not name (`secret`, `headers`, …).
   * Different `provider`: it inherits only the provider-neutral budget fields
   * (`maxTokens`, `maxTokensCap`, `streamTimeout`, `progressTimeout`, `cacheKey`) and must bring its own
   * `secret`, `model` and capability — see `resolveFallbacks`.
   */
  fallback?: Partial<ModelConfig>
  /**
   * Per-model override of {@link MIN_CACHEABLE_TOKENS} — the shortest prefix worth a
   * cache breakpoint. Anthropic's own minimum is model-dependent and NOT monotonic
   * across generations (512 on the newest, 1024 on most, 4096 on a few older ones), so a
   * preset that pins an old model should raise this rather than pay for markers that
   * silently never cache.
   */
  cacheMinTokens?: number
  /**
   * Overrides the provider plugin's own choice of OpenAI prompt-cache mode: `'explicit'` places
   * breakpoints and asks for explicit mode (a Responses-API family not yet listed in
   * `OPENAI_EXPLICIT_CACHE_PREFIXES`), `'implicit'` leaves caching automatic for one that is.
   * Never takes effect outside the Responses API; other providers ignore it.
   */
  cacheMode?: CacheMode
  /**
   * Cache-routing key for providers whose prompt cache is automatic (OpenAI's
   * `prompt_cache_key`): requests sharing a key are routed to the same backend, which
   * raises the hit rate for a shared prefix. Must be STABLE and low-cardinality — one
   * value per role, never per user or per request. Defaults to the config alias.
   */
  cacheKey?: string
  /**
   * How this model runs a provider-hosted web search (`LlmService.webSearch`): a forced dialect,
   * the Anthropic tool version, the OpenRouter engine. Unset, the provider plugin decides. Never
   * inherited by a fallback on another provider.
   */
  webSearch?: WebSearchConfig
  /**
   * How a call with bound tools is put to this model, for a provider plugin that lets the config
   * decide (`LlmPlugin.toolProtocol`): `'native'` — the provider's own tool calling; `'action'` — one
   * structured reply per round, `{ tool, args }`, read back as a tool call (`actionProtocolHelper`).
   * Unset, or on a plugin without the hook: native. Never inherited by a fallback on another provider.
   */
  toolProtocol?: ToolProtocol
}

/**
 * How a model is asked to call tools: `'native'` through the provider's tool calling, `'action'`
 * through one structured `{ tool, args }` reply per round (`actionProtocolHelper`).
 */
export type ToolProtocol = 'native' | 'action'

export interface LlmServiceOptions {
  /** The full config list; resolved by `alias` on every `getModel` call. */
  models: () => ModelConfig[]
  /**
   * Connection deadline (ms) applied to every model this service builds, unless the model's own
   * config overrides it. This is the knob an application sets where it composes its
   * context — one place to tune how long the whole deployment waits on a silent provider,
   * without touching a preset. Falls back to {@link MODEL_STREAM_TIMEOUT_MS}.
   */
  streamTimeout?: number
  /**
   * Progress deadline (ms) applied to every model this service builds, unless the model's own config
   * overrides it — how long a kept-alive connection may deliver no content. Falls back to
   * {@link MODEL_PROGRESS_TIMEOUT_MS}.
   */
  progressTimeout?: number
}

/**
 * Model factory and registry. Builds a `BaseChatModel` from a `ModelConfig` through the
 * registered provider plugins, memoizing per alias+override so repeated resolution of a
 * role does not rebuild the client.
 */
export interface LlmService extends InitializedService {
  models: Map<string, BaseChatModel>

  callbacks: (BaseCallbackHandler | CallbackHandlerMethods)[]

  addCallbacks: (callbacks: (BaseCallbackHandler | CallbackHandlerMethods)[]) => void

  /** Resolve (and cache) the model registered under `alias`, with an optional patch. */
  getModel: (alias: string, override?: Partial<ModelConfig>, createNew?: boolean) => BaseChatModel

  /** The configured model list, as supplied by {@link LlmServiceOptions.models}. */
  configs: () => ModelConfig[]

  /**
   * A provider-hosted web search on the model registered under `alias` — resolved exactly as
   * {@link getModel} resolves it (presets, override, the output fit), primary rung only. The
   * search goes to the provider directly, so an installed LLM proxy never reroutes it.
   */
  webSearch: (alias: string, override?: Partial<ModelConfig>) => WebSearch

  /**
   * What the model registered under `alias` accepts, rung by rung — resolved exactly as
   * {@link getModel} resolves it (presets, override, the fallback chain), without building a client.
   */
  capabilities: (alias: string, override?: Partial<ModelConfig>) => ModelCapabilities
}

export interface WithLlmService {
  llm: () => LlmService
}

/** The part of {@link LlmService} this package implements — see {@link llmServiceApi}. */
export interface LlmServiceApi extends Pick<LlmService, 'models' | 'callbacks' | 'addCallbacks' | 'getModel' | 'configs' | 'webSearch' | 'capabilities'> {}

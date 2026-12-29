import type { BaseChatModel } from '@langchain/core/language_models/chat_models'
import type { BaseCallbackHandler, CallbackHandlerMethods } from '@langchain/core/callbacks/base'
import type { AIMessage, AIMessageChunk, MessageFieldWithRole, ToolCall } from '@langchain/core/messages'
import type {
  CacheTtl, CacheTtlPolicy, MediaRequestLimits, ModelEffort, PromptBlock, PromptRegion, StructuredMode,
} from '@owlmeans/llm-common'
import type { ModelConfig, ToolProtocol } from '../types.js'
import type { MediaPart } from '../helpers/media/types.js'
import type { CacheBoundary, ThinkingOff } from './consts.js'
import type { LlmSearchDialect } from '../search/types.js'
import type { LlmFetch } from './transport/types.js'

/**
 * What ONE attempt's client reports about its own traffic — handed to `refine` as
 * {@link LlmRefineParams.observe}, built afresh for every attempt, so two attempts in flight never
 * hear each other. The model keeps the attempt alive on it: every byte re-arms the connection
 * deadline, and the progress deadline is armed once a request left.
 */
export interface LlmFetchObserver {
  /**
   * The fetch this attempt's client uses: `fetch` (the client's own — a transport's or a
   * background-aware one — or, when it has none, the global fetch read at call time), noting that a
   * request left and every byte that arrives in a response body: SSE comments, keepalives and
   * pings included. Once the attempt has ended nothing is noted any more; the bytes pass unchanged.
   */
  wrap: (fetch?: LlmFetch) => LlmFetch
  /** A provider stream this attempt reads was dropped and resumed where it stopped. */
  resumed: (event: LlmStreamResume) => void
}

/** One resumed provider stream (OpenAI background mode). */
export interface LlmStreamResume {
  /** The `sequence_number` of the last event delivered before the drop; the resumed stream continues after it. */
  after: number
  /** Resumes of this response so far. */
  resumes: number
}

/** The effort levels one model accepts, least work first, and the one it uses when unset. */
export interface EffortSupport {
  levels: ModelEffort[]
  default: ModelEffort
}

export interface LlmBuildParams {
  /** Alias the config was registered under — used only for error reporting. */
  alias: string
  /**
   * Fully resolved config with the secret already stripped. Whatever the plugin puts
   * on the client as `metadata.config` is what `readConfig` later reads back, so the
   * plugin should apply its model default to this object before building.
   */
  config: ModelConfig
  secret: string
  callbacks: (BaseCallbackHandler | CallbackHandlerMethods)[]
}

export interface LlmRefineParams {
  /** The model to rebuild — the primary, or the fallback once escalation kicked in. */
  base: BaseChatModel
  /**
   * 0-based position on the call's ladder (`escalation` + the attempt's index): which rung runs,
   * and `> 0` on every retry whatever refused the previous answer.
   */
  attempt: number
  /**
   * How far the output budget climbs: `escalation` + the BUDGET-FIXABLE failures so far — a null,
   * empty or unparseable answer. A filter or schema refusal, a stalled stream or a transport error
   * asks again at the same budget. The output budget doubles and an absolute
   * reasoning cap halves with it. Omitted (a plugin called directly), it is `attempt`.
   */
  climb?: number
  /**
   * Budget-fixable failures since the call entered the active rung (the primary or one fallback),
   * counted from the seed's own position on the rung it starts on; effort climbs with it, so every
   * rung starts from its own declared level. Omitted, it is `attempt`.
   */
  rungAttempt?: number
  /** Call-site temperature override (`invoke`). */
  temperature?: number | undefined
  /** Hard ceiling the doubled output budget is clamped to. */
  maxOutputCap: number
  /**
   * This attempt's traffic observer. A plugin whose client speaks HTTP gives the instance it returns
   * `observe.wrap(<the client's fetch>)` — on the refined instance only, never at `build` — so the
   * attempt's deadlines hear its bytes. A plugin that sends no request of its own (a delegated
   * performer) ignores it, and the attempt then never gets a progress deadline. Omitted (a plugin
   * called directly), the client keeps its fetch.
   */
  observe?: LlmFetchObserver
}

/** One rendered section of the composed prompt, in emission order. */
export interface LlmSystemBlock {
  block: PromptBlock
  text: string
  /** Where the block travels — set by the prompt service on every block it composes. */
  region?: PromptRegion
}

/**
 * One place in a prepared request where a cache breakpoint MAY go — every stability boundary of
 * the prompt layout, whether or not it ends up marked. A plugin places the ones whose prefix
 * reaches its model's minimum, earliest first, until the budget is spent.
 */
export interface PromptBoundary {
  kind: CacheBoundary
  /** Index of the message the boundary closes. */
  message: number
  /** For a boundary inside the system message: the index (in `PromptPlan.system`) of its last block. */
  segment?: number
  ttl: CacheTtl
  /** Characters of the prompt up to and including this boundary. */
  prefixChars: number
}

/**
 * A prepared request, before any provider dialect: plain-string system and project messages, the
 * caller's conversation and the final message with its tail, plus where each breakpoint could go.
 */
export interface PromptPlan {
  /** The ORIGINAL (unrefined) model of the rung being prepared. */
  model: BaseChatModel
  /** That rung's config. */
  config: Partial<ModelConfig>
  messages: MessageFieldWithRole[]
  /** The composed blocks the system message (`messages[0]`) was joined from; empty when none was composed. */
  system: LlmSystemBlock[]
  /** Candidate breakpoints in prefix order — TTLs never rise along it. */
  boundaries: PromptBoundary[]
  /** How many breakpoints this request may carry. */
  budget: number
}

/** A plugin's rendering of a {@link PromptPlan}, or of a loop round. */
export interface PromptPatch {
  /** The messages to send — new objects wherever a marker went; the plan's own are never edited. */
  messages: MessageFieldWithRole[]
  /** Call options the dialect needs on the request (an explicit cache mode, an automatic marker). */
  options?: Record<string, unknown>
  /** Breakpoints placed. */
  placed: number
}

/** What a tool loop knows about the opening of its conversation. */
export interface LlmLoopCacheHints {
  /** The composed blocks of the system message, to split it at its stable boundaries. */
  system?: LlmSystemBlock[]
  /** Index of the project message, when the loop sends one. */
  project?: number
  /** The composed cache lifetimes; `'5m'` wherever unset. */
  ttl?: CacheTtlPolicy
}

/**
 * Everything that differs between inference providers, in one replaceable unit.
 *
 * Registration order matters for instance-based lookup (`resolvePlugin` with no
 * `provider` in the config): the FIRST plugin whose `owns` matches wins, so the
 * conservative member of a family must be registered before the permissive one.
 * See `plugins/index.ts`.
 */
export interface LlmPlugin {
  /** Provider identifier — a `ModelProvider` value, or a custom string. */
  type: string

  /**
   * Instance behaviour group. Two plugins that construct the same client class share a
   * family (e.g. `openai` and `compatible` both produce `ChatOpenAI`). The retry
   * escalator refuses to switch to a fallback from a different family, because the
   * structured-output call shape would change mid-call.
   */
  family: string

  /** Construct the chat client from a resolved config. */
  build: (params: LlmBuildParams) => BaseChatModel

  /** Does this model instance belong to this plugin's client family? */
  owns: (model: BaseChatModel) => boolean

  /**
   * Rebuild the model for one attempt — attempt 0 included: raise the output budget toward
   * `maxOutputCap` with `climb`, climb effort with `rungAttempt`, and apply any provider-specific
   * escalation (e.g. shrinking a reasoning budget so the extra tokens become visible output).
   */
  refine: (params: LlmRefineParams) => BaseChatModel

  /**
   * Does this plugin turn the model's reasoning off NATIVELY when the config asks for it
   * (`ModelConfig.disableThinking`)? When it does, the service must not also inject the
   * `/no_think` prompt directive — that is a soft switch for models with no request-level
   * control, and on a provider that has one it is nothing but text in the prompt.
   */
  suppressesThinking?: (config: Pick<ModelConfig, 'model' | 'disableThinking'>) => boolean

  /**
   * Which `ModelConfig.effort` levels this model accepts, given how the config treats
   * thinking — or `undefined` when it accepts none, in which case no effort is sent.
   */
  effort?: (config: Pick<ModelConfig, 'model' | 'disableThinking'>) => EffortSupport | undefined

  /** How this provider should be asked for schema-conforming output. */
  structuredMode: (config: ModelConfig) => StructuredMode

  /**
   * Provider-specific `tool_choice` for the structured-output tool `toolName`: the shape that
   * pins it, or — for a model that refuses a pinned tool ({@link pinsTool} `false`) — the
   * provider's automatic choice. `config` is the rung's own, so a fallback is asked in its shape.
   */
  toolChoice: (toolName: string, config?: Partial<ModelConfig>) => unknown

  /**
   * Whether {@link toolChoice} pins the tool for this model. Omitted: it always does. When it
   * does not, the request carries an instruction naming the tool (the only way left to ask for
   * the call), and a reply with no tool call is a failed attempt the retry loop repeats.
   */
  pinsTool?: (config: Partial<ModelConfig>) => boolean

  /**
   * Whether this model may be handed look tools (`LlmCallTools`) and asked to call them. `false`: a
   * call with `tools` takes the plain request on this rung. Omitted: any client with `bindTools` may.
   */
  toolCalling?: (config: Partial<ModelConfig>) => boolean

  /**
   * Whether the structured-output tool is sent `strict` (grammar-constrained arguments) for this
   * model and schema. Omitted: never.
   */
  strictTool?: (config: Partial<ModelConfig>, schema: unknown) => boolean

  /**
   * How this model is asked to call bound tools: `'native'` — the provider's own tool calling, as
   * every built-in plugin does; `'action'` — each round is ONE structured reply `{ tool, args }`
   * against the union schema of the bound tools, read back as a tool call
   * (`actionProtocolHelper.schemaOf` / `render` / `read`). For a performer that answers JSON but
   * binds no tools of its own. Omitted: native (`actionProtocolHelper.protocolOf`).
   */
  toolProtocol?: (config: Partial<ModelConfig>) => ToolProtocol

  /**
   * The tool calls this provider's FINAL response names, each with its complete arguments — the
   * record a streamed completion carries beside its chunks — or `undefined` when the completion
   * carries none. Authoritative over the calls langchain rebuilds from the streamed chunks
   * (`toolCallsHelper.reconcile`): ids are the provider's call ids; a call whose arguments do not
   * parse is left out, so its streamed form stands. Omitted: the chunks are the only source.
   */
  toolCallsOf?: (message: AIMessage | AIMessageChunk) => ToolCall[] | undefined

  /**
   * Why a completion must be thrown away although nothing raised: the provider answered 200 and says itself
   * that the output does not match the schema it was asked for, or its stream ended without the provider's own
   * end mark (`ANSWER_CUT_SHORT`) — a connection closed on the way looks like an answer that is over, and what
   * arrived of its last tool call may even parse. None of its text or tool calls is used: the attempt is a null
   * result and is retried. Omitted, or `undefined`: the completion stands.
   */
  discards?: (message: AIMessage | AIMessageChunk) => string | undefined

  /**
   * What stops this provider from SHOWING the model a structured-output schema as written — one
   * line per defect, each naming its JSON pointer. A non-empty answer fails the call before the
   * rung's first request with a fatal `LlmMissconfiguredError`: a model cannot answer what it is
   * never shown, and every retry would fail validation the same way. Omitted: nothing is hidden.
   */
  schemaDefects?: (config: Partial<ModelConfig>, schema: unknown) => string[]

  /** Provider-specific `response_format` for {@link StructuredMode.Native}. */
  responseFormat?: (toolName: string, schema: unknown) => Record<string, unknown>

  /**
   * Render a prepared request in this provider's cache dialect: place breakpoints on the plan's
   * boundaries (skipping those below the model's minimum, within the budget) and name whatever
   * call options the dialect needs. Never edits the plan's message objects. Omit for a provider
   * whose prompt cache needs nothing beyond the order of the bytes.
   */
  patchPrompt?: (plan: PromptPlan) => PromptPatch

  /**
   * Cache one round of a tool loop: strip any marker the messages carry (on copies), mark the
   * stable opening — the system message at its boundaries and the project message — and let the
   * growing conversation be read back round after round. Called with the UNBOUND model.
   */
  loopCache?: (
    messages: MessageFieldWithRole[], model: BaseChatModel, hints?: LlmLoopCacheHints,
  ) => PromptPatch

  /**
   * The cache dialect a config is prepared in (`CacheDialect`). Two rungs of one family in
   * different dialects are prepared separately. Omitted: the family alone decides.
   */
  cacheDialect?: (config: Partial<ModelConfig>) => string

  /**
   * Classify a thrown error as fatal for the retry loop. Return the error to throw
   * immediately, or `null` to let it be retried.
   */
  isFatal?: (e: unknown) => Error | null

  /**
   * This provider's spelling of a neutral media part (`mediaHelper.image` / `document`) for the
   * rung's config — or `undefined` to send the part as built (a langchain standard block). Applied
   * to the prepared copies before any cache marker is placed, so a marker lands on the provider's
   * own block. Omitted: every part goes out as built.
   */
  media?: (part: MediaPart, config: Partial<ModelConfig>) => unknown

  /**
   * Which of the plugin's media spellings a config gets, when there is more than one (OpenAI: the
   * Responses API and chat completions take a PDF differently). A change between rungs prepares
   * the request again. Omitted: one spelling.
   */
  mediaDialect?: (config: Partial<ModelConfig>) => string

  /**
   * The per-request media limits the provider documents for a config. A prepared request over one
   * is refused with `LlmMediaLimitError` before it leaves. Omitted: only the per-part limits apply.
   */
  mediaLimits?: (config: Partial<ModelConfig>) => MediaRequestLimits

  /**
   * Run one provider-hosted web search in this provider's dialect: through the `fetch` it is
   * handed (`makeWebSearch` hands the provider's transport when one was attached with
   * `search: true`, else the global one), never through `llmTransportRegistry` itself or an SDK
   * client (an SDK reads `*_BASE_URL` from the environment). Omitted: the provider cannot search
   * (`LlmSearchUnsupportedError`). Declared per plugin, never in a family spread — a spread
   * would send one provider's key to another's endpoint.
   */
  search?: LlmSearchDialect
}

/** The instance-level behaviours every plugin that constructs a `ChatOpenAI` shares. */
export interface OpenAiFamily {
  family: string
  owns: (model: BaseChatModel) => boolean
  /**
   * langchain converts the OpenAI-shaped tool DEFINITION for either provider, but the
   * `tool_choice` shape is NOT converted — this is the OpenAI spelling.
   */
  toolChoice: (toolName: string) => unknown
  /**
   * `strict: false` keeps schemas that do not satisfy OpenAI strict-mode rules
   * acceptable; the model's own ajv validation still enforces conformance afterwards.
   */
  responseFormat: (toolName: string, schema: unknown) => Record<string, unknown>
  /** A 400 means the request itself is malformed — retrying re-sends the same shape. */
  isFatal: (e: unknown) => Error | null
  refine: (params: LlmRefineParams) => BaseChatModel
  /**
   * A Responses API stream that began (`response.created`) and never told its end (`response.completed`,
   * `response.incomplete`). Chat completions is not judged: many a compatible server ends without a `finish_reason`.
   */
  discards: (message: AIMessage | AIMessageChunk) => string | undefined
  /**
   * The Responses API's own record of a streamed answer's function calls: the `function_call`
   * items of `response_metadata.output` (`response.completed`), arguments parsed, ids the call ids.
   * `undefined` for chat completions, which carries no such record.
   */
  toolCallsOf: (message: AIMessage | AIMessageChunk) => ToolCall[] | undefined
  /**
   * The chat-completions spelling of a media part: an image as `image_url` with a data URL (the
   * Responses converter turns it into `input_image`), a PDF as `file` with `file_data`.
   */
  media: (part: MediaPart, config: Partial<ModelConfig>) => unknown
}

/** What one Anthropic model family accepts, where the families differ in ways that are a 400. */
export interface AnthropicModelSupport extends EffortSupport {
  /** Model-id prefix; the table below is first match wins, so a longer id comes first. */
  prefix: string
  /**
   * The `thinking.type` that turns up-front thinking off. `null`: the model always thinks and
   * refuses every off switch, so the request sends no `thinking` and effort is the only control.
   * Omitted: `disabled`.
   */
  thinkingOff?: ThinkingOff | null
  /** The highest effort the model accepts together with its off switch. */
  thinkingOffCeiling?: ModelEffort
  /**
   * An absent `thinking` field means adaptive thinking here (the 5 family). On Opus 4.8/4.7 it
   * means none, so they are not marked.
   */
  thinksByDefault?: boolean
  /** `tool_choice` `any` / `tool` is a 400: only `auto` and `none` are accepted. */
  rejectsForcedTool?: boolean
  /** The model's own minimum cacheable prefix, in tokens ({@link MIN_CACHEABLE_TOKENS} when omitted). */
  cacheMinTokens?: number
}

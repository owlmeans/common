import type { BaseChatModel } from '@langchain/core/language_models/chat_models'
import type { AIMessage, BaseMessage, HumanMessage } from '@langchain/core/messages'
import type { StructuredToolInterface } from '@langchain/core/tools'
import type { BasicConfig, BasicContext, InitializedService } from '@owlmeans/context'
import type { FlowModel, FlowProvider, ShallowFlow } from '@owlmeans/flow'
import type { Execution, LlmPlugin, MediaPart, ModelInputItem, PromptService } from '@owlmeans/llm'
import type { AgentRunStatus, ConversationEvent, ConversationRef, PipelineSpec, PipelineState } from '@owlmeans/agent-common'
import type { BaseCheckpointSaver } from '@langchain/langgraph'
import type { AgentTransport } from './runtime/types.js'
import type { ConversationStore, PipelineRunStore } from './stores/types.js'
import type { PipelineModel, PipelineOptions } from './pipeline/runner/types.js'

/** Tools an agent may call, keyed however the caller likes — resolution is by `tool.name`. */
export interface AgentToolSet { [key: string]: StructuredToolInterface }

/**
 * What the caller gets told about each model call.
 *
 * Shaped to match `spectate(spectator, callType)` from `@owlmeans/llm` exactly, so an application
 * that already has a spectator passes the curried function straight in. `retries` carries the
 * loop's turn number, and `model` the id of the model that answered.
 */
export interface AgentSpectateHook {
  (
    input: ModelInputItem[], message: AIMessage, action: string, retries: number, startedAt?: number,
    model?: string,
  ): Promise<unknown>
}

/** A model call that gave no usable answer, and whose round is asked again: of the same model, or of the next fallback. */
export interface AgentRetry {
  error: unknown
  action: string
  /** The model that failed. */
  model?: string
}

export interface AgentRetryHook {
  (retry: AgentRetry): void
}

/** A run's model rounds read anew at every round: a run whose work grows with what it finds to do. */
export interface AgentTurns {
  (): number
}

/** A run's deadline read anew at every check, in epoch milliseconds; `undefined` is no deadline. */
export interface AgentDeadline {
  (): number | undefined
}

export interface AgentOptions {
  /** The execution the run belongs to. Its `prompt` policy is the agent's persona. */
  exec: Execution
  /** Overrides the model resolved from the execution. */
  agentModel?: BaseChatModel
  tools: AgentToolSet
  /**
   * Static context. Lands in `PromptBlock.Context` — the project message, behind the cached
   * system region — never in the system message other runs share.
   */
  context?: string[]
  conversation?: ConversationRef
  /** LangGraph entrypoint name; shows up in traces. */
  entrypoint?: string
  spectate?: AgentSpectateHook
  /** Told of every call whose round is asked again; a hook that throws is logged and counts as none. */
  onRetry?: AgentRetryHook
  prompts?: () => PromptService
  /**
   * Cheap model offered to prompt plugins for a single side call while the run's system
   * prompt is composed — normally `() => executions().utility(exec)`. Nothing resolves one
   * by default: the agent holds an execution, not the service that knows its policy.
   */
  utility?: () => BaseChatModel | undefined
  /**
   * Provider plugin used for cache placement on the primary. Resolved from the model when omitted
   * (`llmPluginRegistry.resolveFor`, so a model the service built gets its own provider's). A
   * fallback that answers a run the primary cannot see (an image, a PDF) is marked by its own.
   */
  provider?: LlmPlugin
  maxTurns?: number | AgentTurns
  /**
   * What the model is told once its rounds (`maxTurns`) are spent. With it, the last round's tools are answered, this
   * instruction follows them as the person's turn and ONE call answers — the tools stay declared, none may be chosen,
   * a call it still asks for is dropped — and the run ends with that answer (`AgentResult.exhausted`). Absent: a run
   * still asking for tools past its rounds fails with `AgentLoopExhaustedError`, exactly as before.
   */
  finalAnswer?: string
  /**
   * Errors that must escape `safeInvokeTool`'s containment instead of becoming a tool message.
   *
   * A tool may be a whole pipeline; when what stopped it is an exhausted budget or a refusal,
   * handing the model a readable error is an invitation to pick another tool and spend again.
   */
  fatal?: (e: unknown) => boolean
  /**
   * Whether `invoke()` finalizes the run itself.
   *
   * Leave it on for a caller whose work ends when the model stops talking. Turn it OFF when
   * something runs AFTER the agent that changes the outcome — a validation pass, a build — because
   * a compaction written before that step describes a state that did not survive it, and the
   * "what to do next" it produces is then advice about a world that no longer exists.
   */
  autoFinish?: boolean
  plugins?: AgentPlugin[]
  /**
   * A read-only run: one that must change nothing — an answer given beside another run that holds the subject.
   *
   * The allowlist applies to the MERGED tool set: of the caller's `tools` and of every plugin's, the run keeps only
   * a tool whose own name (`tool.name`) `readOnly.tools` lists, or — of a plugin's — one its plugin declares
   * (`AgentPlugin.readOnly.tools`); a plugin tool nobody declared is taken to write and is withheld. No plugin's
   * `onFinish` runs unless its plugin declares it records nothing (`AgentPlugin.readOnly.finish`). Absent: every
   * tool and every finish hook, exactly as before.
   */
  readOnly?: AgentReadOnlyOptions
  /**
   * The run's wall clock, in epoch milliseconds. Checked between rounds: no model call — nor a fallback after a
   * failed one — starts after it. A call is never cut: one that started before it answers in full and is
   * spectated (billed) like any other, and when that answer arrives past the deadline its tool calls are
   * answered unrun (`AGENT_EXPIRED_TOOL_RESULT`). A run that meets it ends `expired` (`AgentResult.expired`)
   * with what it did so far; tools already running finish. A function is asked at every such check — a run whose time
   * grows with what it finds to do. Absent: no deadline, exactly as before.
   */
  deadlineAt?: number | AgentDeadline
  /**
   * The longest the stream of one model call may stay silent, in milliseconds (`AGENT_CALL_IDLE_MS` when absent;
   * 0 or less: no limit). The only thing that cuts a call: a stream silent for longer fails with
   * `AGENT_CALL_STALLED` — the round goes to a fallback, else the run fails. A caller that must answer sooner than
   * a call may take bounds its own wait for the run.
   */
  callIdleMs?: number
  /**
   * Asked where the run would end — an answer without tool calls, not stopped, before the deadline: a text
   * re-asks the model with it, `null` (or empty) lets the run end there as it always did (the inbox read and
   * closed only then). Runs before every plugin's own `onIdle`; their texts join. Bounded by
   * {@link idleNudges}. Absent (and no plugin hook): the run ends there, exactly as before.
   */
  onIdle?: AgentIdleHook
  /** How many times `onIdle` hooks may re-ask one run. Defaults to `AGENT_IDLE_NUDGES` (3). */
  idleNudges?: number
  /**
   * Asked after every round of tools, before the model is asked again: the tool results to shorten — new text by
   * `tool_call_id` — or `null` to leave the transcript as it is. The results stay in their places and the transcript
   * keeps the new text, so every later round is asked over it. Each change re-writes the provider's prompt cache from
   * that message on: a caller shortens many results at once and rarely, never one a round. A hook that throws is
   * logged and counts as `null`. Absent: every result stays whole, exactly as before.
   */
  shortenResults?: AgentResultsHook
  /**
   * Models that answer the run, in order, after the answering model failed a call with an error that is not
   * `fatal` (its client's own retries spent): the same round is asked again of the next fallback that
   * accepts what the transcript carries, with the run's tools bound to it, and the run stays on it. Its
   * provider marks the rounds from then on (one cache prefix rewrite). Absent or empty: the failure
   * fails the run, exactly as before.
   *
   * A RATE LIMIT that leaves no model to ask instead is waited for (2–10 s at a time, up to ten minutes a round);
   * a stop or the deadline met meanwhile ends the run there, without a further call.
   */
  fallbacks?: BaseChatModel[]
}

/**
 * A hook asked where an agent run would end (`AgentOptions.onIdle`, `AgentPlugin.onIdle`): the text to re-ask the
 * model with, or `null` to let the run end. A hook that throws is logged and counts as `null`.
 */
export interface AgentIdleHook {
  (run: AgentRun, messages: readonly BaseMessage[]): Promise<string | null> | string | null
}

/** New texts for tool results of a running agent, by `tool_call_id` (`AgentOptions.shortenResults`). */
export interface AgentResultsHook {
  (messages: readonly BaseMessage[], turn: number): Promise<Record<string, string> | null> | Record<string, string> | null
}

/** What a read-only run (`AgentOptions.readOnly`) keeps of the tools, beside what each plugin declares itself. */
export interface AgentReadOnlyOptions {
  /** The names (`tool.name`) of the tools that only read — the caller's own and any plugin's. */
  tools?: readonly string[]
}

/**
 * What of a plugin a read-only run (`AgentOptions.readOnly`) keeps. Absent: none of its tools and no finish hook —
 * a plugin is taken to write unless it says otherwise.
 */
export interface AgentPluginReadOnly {
  /** The names (`tool.name`) of the plugin's tools that only read; every other tool it contributes is withheld. */
  tools?: readonly string[]
  /** `true` when `onFinish` records nothing; absent, a read-only run never calls it. */
  finish?: boolean
}

/** An image or PDF a person's message carries into a running loop, with the words that stand in for it. */
export interface AgentInboxMedia {
  /** A neutral part built by `mediaHelper.image` / `mediaHelper.document` of `@owlmeans/llm`. */
  part: MediaPart
  /**
   * What the turn carries instead of the part when the run's model may not be handed it: the rung
   * the run was opened on does not accept its kind, it is over `MEDIA_LIMITS`, or it would take the
   * round over the provider's request limits.
   */
  fallback: string
}

/** A person's message with the images or PDFs it carries. */
export interface AgentInboxEntry {
  text: string
  media?: AgentInboxMedia[]
}

/**
 * Where a person's messages wait while an agent works. The loop reads it; whoever holds it fills it.
 * A message is a plain string, or an {@link AgentInboxEntry} when it carries media.
 */
export interface AgentInbox {
  /** Whatever is waiting, emptied out — `[]` when nothing is. Called before every model call after the first. */
  drain: () => Promise<Array<string | AgentInboxEntry>>
  /**
   * ONE atomic call where the loop would end on an answer without tool calls: the waiting messages
   * come back and the inbox stays open — the loop goes on with them — or, none waiting, the inbox
   * is CLOSED and `[]` comes back, so nothing sent from then on is taken for this run.
   */
  drainOrClose: () => Promise<Array<string | AgentInboxEntry>>
}

export interface AgentInvokeArgs {
  /** LangChain `runName` for the model calls of this run. */
  action?: string
  /** Extra context for this run only — it joins the project message. */
  context?: string[]
  /**
   * The person's stop, honoured at loop boundaries only — never handed to a model call or to the
   * graph. Once aborted, the tool calls of the answer that arrives are answered "not run" instead
   * of running, tools already running finish, and ONE summary call ends the run `stopped`.
   */
  stop?: AbortSignal
  /** The person's messages for a running loop: drained between rounds, closed where it would end. */
  inbox?: AgentInbox
  /** This run's own deadline (epoch ms); the earlier of it and `AgentOptions.deadlineAt` applies. */
  deadlineAt?: number
}

export interface AgentRunOutcome {
  status: AgentRunStatus
  /** What happened after the loop — a fixer verdict, a build result. Reaches the compaction. */
  note?: string
  error?: Error
}

/** What a plugin sees. Deliberately carries no service: a model built standalone has none. */
export interface AgentRun {
  id: string
  conversation: ConversationRef
  exec: Execution
  flow: FlowModel
  /** The text of the ask that opened the run — its text parts when it also carries images or PDFs. */
  prompt: string
  action: string
}

export interface AgentRunHandle {
  id: string
  conversation: ConversationRef
  /** Fires `onFinish` on every plugin. Idempotent — a second call is a no-op, never a second event. */
  finish: (outcome: AgentRunOutcome) => Promise<void>
}

export interface AgentResult {
  message: AIMessage
  /** The whole transcript of the run, the opening human message included. */
  messages: BaseMessage[]
  run: AgentRunHandle
  /**
   * `true` when the loop ended on the person's stop; `message` is then its summary (or the answer
   * the stop met). Absent on a run that ended on its own.
   */
  stopped?: boolean
  /**
   * `true` when the loop ended on its deadline (`AgentOptions.deadlineAt`); `message` is then the last answer
   * that arrived — possibly after the deadline, from a call that started before it. Absent on a run that ended
   * otherwise.
   */
  expired?: boolean
  /**
   * `true` when the run spent its rounds and ended with the one answer `AgentOptions.finalAnswer` asked for. Absent
   * on a run that ended otherwise.
   */
  exhausted?: boolean
}

/**
 * The package's own optional-capability seam.
 *
 * A plugin may contribute what an agent knows (`context`), what it can do (`tools`), watch it work
 * (`onTurn`), and act when it stops (`onFinish`). Everything memory- and summary-related in this
 * family is one of these; nothing in the loop itself knows those features exist.
 */
export interface AgentPlugin {
  alias: string
  /** Lower runs first. Defaults to 50. */
  order?: number
  context?: (run: AgentRun) => Promise<string[]>
  tools?: (run: AgentRun) => AgentToolSet
  onTurn?: (run: AgentRun, messages: readonly BaseMessage[]) => Promise<void>
  onFinish?: (run: AgentRun, result: AgentResult, outcome: AgentRunOutcome) => Promise<void>
  /**
   * Asked where the run would end, after `AgentOptions.onIdle` (see there): a text re-asks the model. A read-only
   * run never asks a plugin's hook — a plugin is taken to write.
   */
  onIdle?: AgentIdleHook
  /**
   * What a read-only run keeps of this plugin: the tools that only read, and whether `onFinish` records nothing.
   * Absent: the plugin writes — a read-only run offers none of its tools and skips its finish hook.
   */
  readOnly?: AgentPluginReadOnly
  /**
   * Where pipeline runs of a given scope are recorded. The FIRST plugin that answers wins.
   *
   * A plugin rather than a service option because durability is an optional capability like every
   * other one here: an application that has not wired storage still runs pipelines, it just cannot
   * resume them.
   */
  runs?: (scope: string) => PipelineRunStore | undefined
  /** LangGraph's own persistence for a scope. Absent ⇒ the run replays from the row alone. */
  checkpointer?: (scope: string) => Promise<BaseCheckpointSaver | undefined>
}

export interface AgentModel {
  use: (plugin: AgentPlugin) => void
  /**
   * Run the loop. A `HumanMessage` may carry `mediaHelper` image / PDF parts: the first rung of the
   * model's ladder that accepts them answers, and `LlmMediaUnsupportedError` / `LlmMediaLimitError`
   * refuse the run before it starts when none does or a provider limit is exceeded.
   */
  invoke: (input: string | HumanMessage, args?: AgentInvokeArgs) => Promise<AgentResult>
  conversation: () => ConversationRef
}

export interface ConversationApi {
  last: (limit?: number) => Promise<ConversationEvent[]>
  append: (event: Omit<ConversationEvent, 'id' | 'seq' | 'createdAt'>) => Promise<ConversationEvent>
}

export interface AgentServiceOptions {
  /** Extra flows the provider should serve. The run lifecycle flow is always included. */
  flows?: ShallowFlow[]
  transport?: AgentTransport
  plugins?: AgentPlugin[]
  conversations?: ConversationStore
}

/** What a caller may leave to the service when it asks for a pipeline. */
export interface AgentPipelineOptions<S extends PipelineState, C>
  extends Omit<PipelineOptions<S, C>, 'runs' | 'checkpointer'> {
  /** The subject the runs belong to; the service resolves storage for it through its plugins. */
  scope: string
  runs?: PipelineRunStore
  checkpointer?: BaseCheckpointSaver
}

export interface AgentService extends InitializedService {
  /** Build an agent with the service's plugins already attached. */
  agent: (options: AgentOptions) => AgentModel
  /**
   * Build a pipeline with the service's storage already attached.
   *
   * The only difference from calling `makePipeline` directly: the run store and the checkpointer
   * are resolved from the registered plugins, so a consumer that has wired durability once gets it
   * everywhere without threading it through every call site.
   */
  pipeline: <S extends PipelineState, C>(
    spec: PipelineSpec, options: AgentPipelineOptions<S, C>
  ) => Promise<PipelineModel<S, C>>
  use: (plugin: AgentPlugin) => void
  plugins: () => AgentPlugin[]
  flow: FlowProvider
  transport: () => AgentTransport
  /** Conversation access for callers that want it outside a run. No store bound → empty results. */
  conversation: (ref: ConversationRef) => ConversationApi
}

export interface WithAgentsService {
  agents: () => AgentService
}

export interface AgentContext<C extends BasicConfig = BasicConfig> extends BasicContext<C>, WithAgentsService {}

export interface AgentServiceApi extends Pick<
  AgentService, 'agent' | 'use' | 'plugins' | 'flow' | 'transport' | 'conversation' | 'pipeline'
> {}

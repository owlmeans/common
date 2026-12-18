import type { ToolCall } from '@langchain/core/messages'
import type { LlmPlugin } from '../../plugins/types.js'
import type { ModelConfig, ToolProtocol } from '../../types.js'
import type { ActionRejectionKind } from './consts.js'

/** One tool of an action catalogue, provider-neutral: its name, what it does, its arguments' JSON schema. */
export interface ActionTool {
  name: string
  description?: string
  /** The JSON schema of the tool's `args` (an object schema; `$schema` removed). */
  parameters: Record<string, unknown>
}

/** The inside of a function-wrapped tool definition. */
export interface ActionFunctionDefinition {
  name: string
  description?: string
  parameters?: unknown
}

/** A tool definition in the function wrapper `{ type: 'function', function: { name, description, parameters } }`. */
export interface ActionFunctionTool {
  type?: string
  function: ActionFunctionDefinition
}

/** A tool carrying its arguments as `schema` — a langchain structured tool, its schema zod or JSON schema. */
export interface ActionSchemaTool {
  name: string
  description?: string
  schema?: unknown
}

/** Any tool shape the helper accepts — what a model's `bindTools` receives, or an {@link ActionTool}. */
export type ActionToolInput = ActionTool | ActionFunctionTool | ActionSchemaTool

/** Why one action reply was refused, written to be handed back to the performer as is. */
export interface ActionRejection {
  kind: ActionRejectionKind
  /** What was wrong and what to send instead. */
  reason: string
  /** The tool the reply named, when it named one. */
  tool?: string
  /** Each argument error as `<pointer> <message>` — {@link ActionRejectionKind.InvalidArgs} only. */
  errors?: string[]
}

/** A reply read as one valid action. */
export interface ActionAccepted {
  ok: true
  /** Exactly one call, its arguments as validated (and coerced to the schema); no id — the caller assigns one. */
  calls: ToolCall[]
}

/** A reply refused. */
export interface ActionRefused {
  ok: false
  rejection: ActionRejection
}

/** What {@link ActionProtocolHelper.read} makes of a reply. */
export type ActionReading = ActionAccepted | ActionRefused

/**
 * The action protocol: tool calls for a performer that answers structured JSON but binds no tools
 * of its own. Each round is ONE reply `{ tool, args }` validated against the union of the bound
 * tools' shapes and read back as a tool call; batching happens inside one action's arguments
 * (`read.paths[]`). Provider-neutral and deterministic: the same tools give the same schema and the
 * same catalogue bytes.
 */
export interface ActionProtocolHelper {
  /**
   * The tools in the neutral form, in order: function-wrapped definitions unwrapped, a structured
   * tool's zod schema converted to JSON schema, `$schema` dropped. A tool without a name is left out;
   * of two tools with one name the first wins.
   */
  toolsOf: (tools: readonly ActionToolInput[]) => ActionTool[]
  /**
   * The JSON schema of one action: an object whose `anyOf` holds one branch per tool,
   * `{ tool: <const name>, args: <that tool's schema> }`, both required, plus the tool names as an
   * `enum` on `tool` for a reader that does not follow `anyOf`.
   */
  schemaOf: (tools: readonly ActionToolInput[]) => Record<string, unknown>
  /**
   * The tools as a compact catalogue for a prompt: per tool its name and description, its arguments
   * as a one-line type (`{ paths: string[], from?: integer }`) and one line per described argument.
   */
  render: (tools: readonly ActionToolInput[]) => string
  /**
   * Read one reply — reply text, or a value already parsed from JSON — as a tool call. Text may wrap
   * the object in a code fence or prose around it; `args` may be a JSON string; an absent `args` is
   * `{}` unless the reply put other keys beside `tool`; arguments are coerced to the schema
   * (`jsonHelper.coerceToSchema`) and then validated. Never throws: a refusal says why.
   */
  read: (reply: unknown, tools: readonly ActionToolInput[]) => ActionReading
  /**
   * The protocol a plugin asks for under a config: its `toolProtocol` hook's answer, else
   * {@link DEFAULT_TOOL_PROTOCOL} — native, today's behaviour.
   */
  protocolOf: (plugin: Pick<LlmPlugin, 'toolProtocol'> | undefined, config?: Partial<ModelConfig>) => ToolProtocol
}

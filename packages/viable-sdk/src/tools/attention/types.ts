import type { ToolDefinition, ToolResult } from '../types.js'

/**
 * What a conversation was already told, by project. A connector has no notion of a conversation, so one lasts until the
 * project was quiet for {@link ATTENTION_QUIET_MS}. A host that lives between calls keeps it in memory
 * (`createAttentionMemory`); one that answers a request and forgets brings its own store (`ToolDeps.attention`).
 */
export interface AttentionMemory {
  /** Whether this conversation was told about the project. Asking keeps the conversation going. */
  told: (projectId: string) => Promise<boolean>
  /** Take the telling: `true` for exactly one of the callers that ask at once. */
  claim: (projectId: string) => Promise<boolean>
}

/**
 * The cards of a project that wait for a person — open gaps, a failed development or design — told ONCE a conversation, with
 * the first answer about that project given while no card of it is being worked on.
 */
export interface ProjectAttention {
  /** Whether a tool's answers may carry the note: the tool is about a project and reaches the platform. */
  carries: (tool: ToolDefinition) => boolean
  /**
   * Whether a DECLARED answer shape gains the note as a field of its own. A server started with its client declares it. A
   * URL-configured one never does: its clients keep a shape for longer than a deploy lasts and refuse an answer with a
   * field they do not know — there the note is a text of the answer alone.
   */
  readonly declares: boolean
  /**
   * The tool's result with the note (`ToolResult.attention`) when there is something to tell, else the result as it is. A
   * refusal never carries it. Never throws and never takes longer than {@link ATTENTION_WAIT_MS}.
   */
  added: (args: Record<string, unknown>, result: ToolResult) => Promise<ToolResult>
}

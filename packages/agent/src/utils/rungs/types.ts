import type { BaseChatModel } from '@langchain/core/language_models/chat_models'
import type { BaseLanguageModelInput } from '@langchain/core/language_models/base'
import type { AIMessageChunk, BaseMessage } from '@langchain/core/messages'
import type { Runnable } from '@langchain/core/runnables'
import type { LlmPlugin } from '@owlmeans/llm'
import type { AgentToolSet } from '../../types.js'
import type { AnsweringRung } from '../media/types.js'

/** The model a run is answered by right now, with everything provider-shaped that follows from it. */
export interface ActiveRung {
  rung: AnsweringRung
  /** The provider plugin that marks its rounds — the caller's for the primary, resolved for any other model. */
  provider?: LlmPlugin
  /** The model with the run's tools bound — the model itself when it binds none. */
  tooled: Runnable<BaseLanguageModelInput, AIMessageChunk>
  /** Whether `tool_choice` may be sent: tools are declared. */
  choosable: boolean
  /** The provider's id of the answering model, for billing. */
  modelId?: string
}

/** What {@link RungUtils} is built from. */
export interface RungUtilsParams {
  /** The rung the opening chose. */
  opening: AnsweringRung
  /** The caller's provider plugin for the primary (`AgentOptions.provider`), else resolved. */
  primaryProvider?: LlmPlugin
  /** `AgentOptions.fallbacks`, in order. */
  fallbacks: readonly BaseChatModel[]
  tools: AgentToolSet
}

/**
 * The rungs one run may be answered by: the one the opening chose, then each of `AgentOptions.fallbacks`
 * in turn after a provider failure. Package-private: one per run, never re-exported.
 */
export interface RungUtils {
  active: () => ActiveRung
  /**
   * Moves to the next untried fallback that accepts what the transcript carries, and binds the run's tools
   * to it. `false` — nothing moved — when none is left.
   */
  next: (transcript: readonly BaseMessage[]) => boolean
}

import type { BaseChatModel } from '@langchain/core/language_models/chat_models'
import { llmPluginRegistry } from '@owlmeans/llm'
import type { LlmPlugin } from '@owlmeans/llm'
import { loopMediaUtils } from './media.js'
import type { AnsweringRung } from './media/types.js'
import type { ActiveRung, RungUtils, RungUtilsParams } from './rungs/types.js'

/** The provider's id of the model a run talks to, for billing — the config's, else the client's own. */
const modelIdOf = (model: unknown): string | undefined => {
  const typed = model as { metadata?: { config?: { model?: string } }, model?: unknown, modelName?: unknown }
  const id = typed.metadata?.config?.model ?? typed.model ?? typed.modelName
  return typeof id === 'string' ? id : undefined
}

export const makeRungUtils = ({ opening, primaryProvider, fallbacks, tools }: RungUtilsParams): RungUtils => {
  const seat = (rung: AnsweringRung, provider: LlmPlugin | undefined): ActiveRung => {
    const declared = Object.values(tools)
    const tooled = rung.model.bindTools?.(declared) ?? rung.model

    return {
      rung, provider, tooled,
      // `tool_choice` is sent only where tools are declared: both providers refuse it without them.
      choosable: rung.model.bindTools != null && declared.length > 0,
      modelId: modelIdOf(rung.model),
    }
  }

  let current = seat(opening, opening.index === 0 ? primaryProvider : llmPluginRegistry.resolveFor(opening.model))
  let tried = 0

  const active: RungUtils['active'] = () => current

  const next: RungUtils['next'] = transcript => {
    const needs = loopMediaUtils.needsOf(transcript)
    while (tried < fallbacks.length) {
      const candidate: BaseChatModel = fallbacks[tried++]!
      let rung: AnsweringRung
      try {
        // The fallback answers when it accepts what the transcript carries — else the first of its own ladder that does.
        rung = loopMediaUtils.answering(candidate, needs)
      } catch {
        continue
      }
      current = seat(rung, llmPluginRegistry.resolveFor(rung.model))

      return true
    }

    return false
  }

  return { active, next }
}

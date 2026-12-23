import { AIMessage, type MessageContent } from '@langchain/core/messages'
import { EMPTY_CONTENT_STUB } from '../consts.js'
import { THINKING_BLOCK_TYPES } from './consts.local.js'
import type { ThinkingHelper } from './thinking/types.js'

export const createThinkingHelper = (): ThinkingHelper => {
  const isThinking = (part: unknown): boolean =>
    THINKING_BLOCK_TYPES.includes((part as { type?: string } | null)?.type ?? '')

  /** A message is never left with nothing to send: the provider refuses an empty turn. */
  const contentOf = (kept: unknown[], calls: number): MessageContent =>
    kept.length > 0 ? kept as MessageContent : calls > 0 ? '' : EMPTY_CONTENT_STUB

  const without: ThinkingHelper['without'] = message => {
    if (!(message instanceof AIMessage) || !Array.isArray(message.content) || !message.content.some(isThinking)) {
      return message
    }

    return new AIMessage({
      content: contentOf(message.content.filter(part => !isThinking(part)), message.tool_calls?.length ?? 0),
      ...(message.id != null ? { id: message.id } : {}),
      ...(message.name != null ? { name: message.name } : {}),
      additional_kwargs: message.additional_kwargs,
      response_metadata: message.response_metadata,
      ...(message.usage_metadata != null ? { usage_metadata: message.usage_metadata } : {}),
      tool_calls: message.tool_calls,
      invalid_tool_calls: message.invalid_tool_calls,
    })
  }

  return { without }
}

export const thinkingHelper = createThinkingHelper()

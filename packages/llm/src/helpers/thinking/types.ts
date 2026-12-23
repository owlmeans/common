import type { BaseMessage } from '@langchain/core/messages'

/**
 * Replayed thinking. Claude 5.5 and later tie a thinking block to the history before it: a request that
 * changes the system prompt, the tools or any message ahead of a replayed block is answered with a 400
 * (always on Opus 5.6 and Sonnet 5.6). Text and tool calls are not checked.
 */
export interface ThinkingHelper {
  /**
   * The message without its thinking blocks — a copy; the same object when it carries none. A loop that
   * edits its own history applies it to EVERY earlier message: the blocks a request carries must be an
   * unbroken run, so one left out in the middle is refused as well.
   */
  without: (message: BaseMessage) => BaseMessage
}

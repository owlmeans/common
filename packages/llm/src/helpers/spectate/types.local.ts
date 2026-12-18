import type { SpectatorMemoMessage } from '@owlmeans/llm-common'

/** An entry's messages under a memo, and the fingerprints the entry emits in full. */
export interface MemoizedMessages {
  messages: SpectatorMemoMessage[]
  /** Recorded in the memo once the sink accepted the entry. */
  fresh: Set<string>
}

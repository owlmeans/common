import type { SpectatorAttribution } from '@owlmeans/llm-common'

/**
 * What one conversation already emitted in full, by message fingerprint — so a message it repeats
 * is emitted again only as a reference (`{ fingerprint, ref: true, content: '' }`). Scope one memo
 * to one conversation: a reader resolves a reference within it. A plain `Set<string>` satisfies it.
 */
export interface SpectateMemo {
  /** Whether a message with this fingerprint was already emitted in full under this memo. */
  has: (fingerprint: string) => boolean
  /** Record a message emitted in full — called only after the sink accepted the entry carrying it. */
  add: (fingerprint: string) => void
}

/**
 * Optional behaviour of one `spectate` binding; without any, entries are exactly as before. With
 * either, the sink receives an `AttributedSpectatorArgument` (memo messages: `SpectatorMemoMessage`) —
 * structurally a `SpectatorArgument`, but a sink that validates against a closed schema refuses the
 * extra fields until it declares them.
 */
export interface SpectateOptions {
  /**
   * The conversation's memo. With one, every message carries its `fingerprint`, and a prompt
   * message already emitted in full is emitted as a reference: no `raw`, empty `content`, its
   * `usage` kept. The completion is always emitted in full.
   */
  memo?: SpectateMemo
  /** Where the call belongs (`AttributedSpectatorArgument.attribution`), passed to the sink unchanged. */
  attribution?: SpectatorAttribution
}

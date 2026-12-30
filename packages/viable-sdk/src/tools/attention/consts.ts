import { ViableWorkcardStatus, viableWorkHelper } from '@owlmeans/viable-common'
import { z } from 'zod'

/** How long a project must be quiet for the next call about it to begin a new conversation. */
export const ATTENTION_QUIET_MS = 30 * 60_000

/** What reading the cards may add to a tool's answer, beyond the tool's own deadline and inside every host's ceiling. */
export const ATTENTION_WAIT_MS = 5_000

/** The cards named one by one; the rest are counted. */
export const ATTENTION_CARDS_MAX = 10

/** The cards read at most. */
export const ATTENTION_CARDS_READ = 100

/** How much of a card's own warning, and of its title, a line says. */
export const ATTENTION_WARNING_MAX = 240
export const ATTENTION_TITLE_MAX = 120

/** The statuses the note is about, in the order it tells them — the board's: gaps, a failed development, a failed design. */
export const ATTENTION_STATUSES: readonly string[] = Object.freeze([
  ViableWorkcardStatus.Gaps, ViableWorkcardStatus.Failed, ViableWorkcardStatus.DesignFailed,
])

/** What is read: those, and every status a run works in — one such card and nothing is told yet. */
export const ATTENTION_READ_STATUSES: readonly string[] = Object.freeze([
  ...ATTENTION_STATUSES, ...Object.values(ViableWorkcardStatus).filter(status => viableWorkHelper.isRunning(status)),
])

/** What a card's status is called in the note; another one reads as its own name. */
export const ATTENTION_STATUS_WORDS: Readonly<Record<string, string>> = Object.freeze({
  [ViableWorkcardStatus.Gaps]: 'open gaps',
  [ViableWorkcardStatus.DesignFailed]: 'design failed',
})

/** The note in a declared answer: a client that shows the structured part in place of the text sees it there. */
export const ATTENTION_FIELD = z.string().optional()
  .describe('Cards that wait for the user\'s decision. Tell the user about them before going on.')

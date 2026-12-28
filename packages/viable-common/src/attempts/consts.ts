import type { AttemptResult, AttemptStage } from './types.js'

/** The shape version of a stored `attempts` document. */
export const CARD_ATTEMPTS_VERSION = 1

/** What an entry's id starts with. */
export const ATTEMPT_ID_PREFIX = 'A'

/** An entry's id: `A<n>`, unique in its card and never given twice. */
export const ATTEMPT_ID_PATTERN = '^A[0-9]+$'

/** The target of a failure that names no criterion, gap, finding or test: the build of the tree itself. */
export const ATTEMPT_BUILD_TARGET = 'build'

/** The five forms of a target (`attemptsHelper.targetOf`). */
export const ATTEMPT_TARGET_PATTERN = `^(?:(?:criterion|gap|finding|test):|${ATTEMPT_BUILD_TARGET}$)`

/** Every {@link AttemptStage}, for a schema's `enum`. */
export const ATTEMPT_STAGES: readonly AttemptStage[] = Object.freeze(['development', 'tests', 'fix-gaps'])

/** Every {@link AttemptResult}, for a schema's `enum`. */
export const ATTEMPT_RESULTS: readonly AttemptResult[] =
  Object.freeze(['fixed', 'still-failing', 'new-failure', 'reverted', 'nothing-written', 'check-corrected'])

/**
 * The entries kept per target. The log is read by the agent before every try and by a person beside the gap: the
 * older ones add length, not knowledge. What was dropped still counts (`CardAttemptsDocument.counts`).
 */
export const ATTEMPTS_PER_TARGET = 12

/** The most characters one text of an entry keeps: a try is told in a few sentences, never as a log. */
export const ATTEMPT_TEXT_CHARS = 600

/** The most writes one entry keeps. */
export const ATTEMPT_WRITES_MAX = 40

/**
 * The circles a target may take. MORE than this closes it: a try that brings the tree back to a state that already
 * failed cannot end differently, and only a person's word can move it on.
 */
export const ATTEMPT_CIRCLES_MAX = 2

/** The tries a target may take even when none of them is a circle — the safety net under {@link ATTEMPT_CIRCLES_MAX}. */
export const ATTEMPT_TRIES_MAX = 10

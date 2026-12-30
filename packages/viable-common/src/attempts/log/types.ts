import type { AttemptCount, AttemptDraft, AttemptEntry, AttemptWrite, CardAttemptsDocument } from '../types.js'

/** The address of what a try puts right, one builder per form. */
export interface AttemptTargets {
  /** `criterion:<id>` */
  criterion: (id: string) => string
  /** `gap:<id>` */
  gap: (id: string) => string
  /** `finding:<key>` */
  finding: (key: string) => string
  /** `test:<file>#<name>` */
  test: (file: string, name: string) => string
  /** `build` */
  build: () => string
}

/**
 * The retry log of a card: what was tried on each thing that failed, so no try is made twice and a target the agent
 * cannot put right closes instead of taking the whole run. Pure and clock-free; no document is changed in place, and a
 * card with no log yet (`null`) reads as an empty one.
 */
export interface AttemptsHelper {
  /** A log with nothing tried. */
  empty: () => CardAttemptsDocument
  /**
   * The log with one more try, the LAST of its `entries`: under the next id, its texts cut to `ATTEMPT_TEXT_CHARS` and its
   * writes to the first `ATTEMPT_WRITES_MAX`. The target keeps its last `ATTEMPTS_PER_TARGET` entries; its count goes up by
   * one try, and by one circle when the draft carries one.
   */
  append: (document: CardAttemptsDocument | null | undefined, draft: AttemptDraft) => CardAttemptsDocument
  /** The target's entries, oldest first — the ones before its reset included. */
  of: (document: CardAttemptsDocument | null | undefined, target: string) => AttemptEntry[]
  /** The target's tries and circles since its reset, when it had one. */
  countOf: (document: CardAttemptsDocument | null | undefined, target: string) => AttemptCount
  /**
   * The earlier try this write set repeats or undoes; `null` when it brings something new. It does when the files it
   * wrote stand together as they stood right before or right after one of the target's earlier tries: the tree is back
   * in a state that was already tried. A set that wrote nothing (none, or only the content that was there) repeats the
   * latest try — and none, when the target was not tried before.
   */
  stateCircleOf: (document: CardAttemptsDocument | null | undefined, target: string, wrote: readonly AttemptWrite[]) => AttemptEntry | null
  /** The work on the target goes in circles: more than `ATTEMPT_CIRCLES_MAX` of them since its reset. How many tries it took says nothing. */
  closed: (document: CardAttemptsDocument | null | undefined, target: string) => boolean
  /**
   * The log with the target's counting started again at `at` (ISO 8601) — a person's Fix gaps, answer or edited fix gave
   * the agent something new to go on. Its entries stay: what was tried is still worth knowing.
   */
  reset: (document: CardAttemptsDocument | null | undefined, target: string, at: string) => CardAttemptsDocument
  targetOf: AttemptTargets
}

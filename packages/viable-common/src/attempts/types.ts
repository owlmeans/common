// Kept as types: closed string unions, written as literals by every producer.
/** Which run made the try: a card's development, its test stage, or a Fix gaps run. */
export type AttemptStage = 'development' | 'tests' | 'fix-gaps'

/**
 * What the recheck said about a try: the target holds now (`fixed`), fails the same way (`still-failing`), fails in
 * another way (`new-failure`), the write was taken back (`reverted`), or the try wrote nothing (`nothing-written`).
 * `check-corrected`: the try objected to the check instead of writing, and the check, made again with that in mind,
 * passed — nothing in the code was wrong.
 */
export type AttemptResult = 'fixed' | 'still-failing' | 'new-failure' | 'reverted' | 'nothing-written' | 'check-corrected'

/** One file a try wrote. */
export interface AttemptWrite {
  /** Project-relative. */
  path: string
  /** The content hash the try found; `null` — the file did not exist. */
  before: string | null
  /** The content hash it left; `null` — it removed the file. */
  after: string | null
}

/** What failed before a try. */
export interface AttemptFailure {
  summary: string
  /** The address of the evidence that shows it. */
  ref?: string
}

/** The mark of a try that brought nothing new. */
export interface AttemptCircle {
  /** The id of the try it repeated or undid. */
  of: string
  why: string
}

/** One try of the agent at one thing that failed. */
export interface AttemptEntry {
  /** `A<n>`, unique in the card and never given twice. */
  id: string
  /** What was being put right: `criterion:<id>`, `gap:<id>`, `finding:<key>`, `test:<file>#<name>` or `build`. */
  target: string
  /** The criteria the target covers. */
  criteria?: string[]
  /** The gap it ended as. */
  gap?: string
  /** The plan item it was tried in, by slice key. */
  item?: string
  stage: AttemptStage
  runId: string
  /** ISO 8601. */
  at: string
  failed: AttemptFailure
  /** The solution stated before anything was written. */
  proposed: string
  wrote: AttemptWrite[]
  result: AttemptResult
  /** What the recheck saw. */
  observed?: string
  circle?: AttemptCircle
}

/** A try as its run records it: the log gives it the id. */
export interface AttemptDraft extends Omit<AttemptEntry, 'id'> {}

/** How often a target was tried, and how many of the tries were circles. */
export interface AttemptCount {
  tries: number
  circles: number
}

/** The `attempts` document of a card: what the agent tried on what failed. */
export interface CardAttemptsDocument {
  version: number
  /** In the order they were made — the last `ATTEMPTS_PER_TARGET` of each target. */
  entries: AttemptEntry[]
  /** Per target, the tries since the target's reset (since the first try, when it had none) — trimmed entries included. */
  counts?: Record<string, AttemptCount>
  /** Per target, when its counting last started again (ISO 8601). */
  resets?: Record<string, string>
}

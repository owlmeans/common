/** A detached record's chain of state writes: a later write never lands before an earlier one. */
export interface DetachedHolder {
  persisting: Promise<void>
}

/**
 * What the detached commands (check jobs, test stacks) share about their records: each is a process
 * group that outlives the call — and on a restarted host the process — that started it, a state file
 * beside its files that a later process still reads, and an argv marker that finds its processes when
 * nothing else does.
 */
export interface DetachedRecordUtils {
  /** Write `state` as JSON to `file` (its directory made), after every earlier write of `holder`; a failure is logged. */
  persist: (holder: DetachedHolder, file: string, state: object) => Promise<void>
  /** Write `state` as JSON to `file` now — for a record no holder of this process tracks; a failure is logged. */
  write: (file: string, state: object) => Promise<void>
  /** A state file's JSON; `null` when it is missing or unreadable. */
  read: <T>(file: string) => Promise<T | null>
  /** Kill the process group of every process carrying every needle (`spawnHelper.findProcesses`); answers how many. */
  sweep: (needles: string | string[]) => Promise<number>
  /** The id of a ref when it is a string matching `pattern`; `null` otherwise. */
  idOf: (value: unknown, pattern: RegExp) => string | null
}

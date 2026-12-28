import type { ChildProcess } from 'node:child_process'

/** A detached record's chain of state writes: a later write never lands before an earlier one. */
export interface DetachedHolder {
  persisting: Promise<void>
}

/**
 * What the detached commands (check jobs, test stacks) share about their records and processes: each is a process
 * group that outlives the call — and on a restarted host the process — that started it, a state file beside its files
 * that a later process still reads, an argv marker that finds its processes when nothing else does, and a run folder
 * that older runs are pruned from. One spawn, one kill and one reap for every process the test commands start.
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
  /** `bun <argv>` detached in its own process group, its output appended to `log`; no shell — the arguments reach bun verbatim. */
  spawnLogged: (argv: string[], options: DetachedSpawnOptions) => ChildProcess
  /**
   * Kill a live process group by its leader's pid — SIGTERM, then SIGKILL — and wait until the group is gone. Only for a
   * leader that is still running: an exited leader's pid may be another process's by now (`reapGroup`). `options` shortens
   * the waits for a group whose graceful end is worth nothing (a test stack's servers).
   */
  killGroup: (pid: number | undefined, options?: DetachedKillOptions) => Promise<void>
  /**
   * SIGKILL whatever a group still holds after its leader ended — a server a test or an api left running, which would
   * otherwise keep a test port. The group only, never the bare pid.
   */
  reapGroup: (pid: number | undefined) => void
  /**
   * Keep the `keep` newest runs of a run folder (`.viable/{tests,diag,stacks,browser}`), newest by the latest change of
   * any of their entries, and remove the rest; answers how many runs it removed. `idOf` groups entries into one run (a
   * diagnostics job's `<jobId>.{log,job.json,json}`; `null` leaves an entry alone), `exclude` names live runs. A missing
   * folder is nothing to prune.
   */
  prune: (dir: string, keep: number, options?: DetachedPruneOptions) => Promise<number>
  /**
   * The last `bytes` of a file (whole UTF-8 characters only), read from its end — a runaway log is never read
   * whole; `''` when it is missing or unreadable.
   */
  readTail: (file: string, bytes: number) => Promise<string>
  /** The id of a ref when it is a string matching `pattern`; `null` otherwise. */
  idOf: (value: unknown, pattern: RegExp) => string | null
}

/** Where and how a detached process starts. */
/** How long a killed group is waited for, ms: after SIGTERM (`term`) and after the SIGKILL that follows (`kill`); the spawn helper's defaults when absent. */
export interface DetachedKillOptions {
  term?: number
  kill?: number
}

export interface DetachedSpawnOptions {
  cwd: string
  /** The process's whole environment (`childEnvHelper.compose`). */
  env: Record<string, string | undefined>
  /** Its log, absolute: stdout and stderr appended. */
  log: string
}

/** Which entries of a run folder form one run, and which runs are live. */
export interface DetachedPruneOptions {
  /** The run an entry belongs to; default the entry's own name. `null` leaves the entry alone. */
  idOf?: (name: string) => string | null
  /** Runs never removed (running jobs, the stack that is up). */
  exclude?: ReadonlySet<string>
}

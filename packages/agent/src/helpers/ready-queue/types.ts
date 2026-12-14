/** One unit of work the queue may start. */
export interface ReadyItem<T> {
  /** Unique within one run of the queue. */
  key: string
  /**
   * Keys that must finish `done` before this one starts. One that failed or was skipped skips this one
   * (`dependency`), and everything waiting on it in turn.
   */
  after?: readonly string[]
  /**
   * What the item writes — repository-relative files or folders. Two items whose sets overlap never run
   * at the same time; an item without one conflicts with nothing but an item holding `*`
   * (`READY_WRITES_ALL`), which runs alone.
   */
  writes?: readonly string[]
  value: T
}

/** What a piece of work is handed beside its item — to pass on to whatever it calls. */
export interface ReadyWorkContext {
  /** The queue's absolute deadline, epoch milliseconds. */
  deadlineAt?: number
  /** The queue's cooperative stop. */
  stop?: AbortSignal
}

export interface ReadyWork<T, R> {
  (item: ReadyItem<T>, context: ReadyWorkContext): Promise<R>
}

/** Why an item never started: a dependency failed or was skipped, the deadline passed, or the stop came. */
export type ReadySkipReason = 'dependency' | 'deadline' | 'stop'

export type ReadyStatus = 'done' | 'failed' | 'skipped'

export interface ReadyOutcome<R> {
  key: string
  status: ReadyStatus
  /** What the work returned — `done` only. */
  result?: R
  /** What the work threw — `failed` only. */
  error?: Error
  /** `skipped` only. */
  reason?: ReadySkipReason
  /** A `dependency` skip: the keys it waited on that failed or were skipped. */
  blockedBy?: string[]
  /** When its dependencies were all done, epoch milliseconds — absent for an item that never got there. */
  readyAt?: number
  /** When it started. `startedAt - readyAt` is the time a write-set conflict or the cap held it back. */
  startedAt?: number
  endedAt?: number
}

export interface ReadyQueueOptions {
  /** At most this many items run at once. Default `DEFAULT_READY_CONCURRENCY` — one: serial. */
  concurrency?: number
  /** No item starts at or after it, epoch milliseconds; the rest are skipped `deadline`. Running ones finish. */
  deadlineAt?: number
  /** Once aborted, no item starts; the rest are skipped `stop`. Running ones finish. */
  stop?: AbortSignal
  /** Whether two write entries conflict. Default: `ReadyQueueHelper.overlaps`. */
  conflicts?: (a: string, b: string) => boolean
}

export interface ReadyQueueResult<R> {
  /** One per item, in the order the items were given — whatever order they ran in. */
  outcomes: ReadyOutcome<R>[]
  /** Keys in the order they started. */
  started: string[]
  /** Present when a deadline or a stop left items unstarted. */
  stopped?: 'deadline' | 'stop'
}

/**
 * Ready-work scheduling: an item starts as soon as its dependencies are done and no running item
 * writes where it writes, within a concurrency cap — never in fixed groups that wait for their slowest
 * member. When several items are ready, the one given first starts first, and outcomes come back in
 * the given order, so a caller merging them merges deterministically.
 */
export interface ReadyQueueHelper {
  /**
   * Run every item. A work failure is an OUTCOME, never a throw — its dependents are skipped and every
   * independent item still runs. Throws `ReadyQueueError` before anything starts when the list itself
   * is wrong (`validate`).
   */
  run: <T, R>(items: readonly ReadyItem<T>[], work: ReadyWork<T, R>, options?: ReadyQueueOptions) => Promise<ReadyQueueResult<R>>
  /** Throws `ReadyQueueError` naming EVERY fault: duplicate keys, unknown dependencies, cycles. */
  validate: <T>(items: readonly ReadyItem<T>[]) => void
  /**
   * Whether two write entries overlap: the same path, or one a folder holding the other. `*`, `.` and
   * the empty path mean the whole tree and overlap everything.
   */
  overlaps: (a: string, b: string) => boolean
}

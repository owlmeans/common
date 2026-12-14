/** Anything that knows what is left of a budget — a pipeline step's context is one. */
export interface DeadlineSource {
  remainingMs: () => number | undefined
}

/**
 * Absolute deadlines, in epoch milliseconds.
 *
 * A budget handed down as "milliseconds left" drifts by every hop's own latency; an absolute deadline
 * means the same instant to every step, child run, tool and port it reaches. Every member is total:
 * `undefined` is "no deadline", never an error.
 */
export interface DeadlineHelper {
  /** The deadline `source`'s remaining budget names, or `undefined` when it has none. */
  of: (source: DeadlineSource) => number | undefined
  /** The earliest of the given deadlines, ignoring absent ones; `undefined` when none is given. */
  earliest: (...deadlines: Array<number | undefined>) => number | undefined
  /** Milliseconds left before `deadlineAt`, never negative; `undefined` without one. */
  remaining: (deadlineAt?: number) => number | undefined
  /** Whether `deadlineAt` has passed. Never true without one. */
  passed: (deadlineAt?: number) => boolean
}

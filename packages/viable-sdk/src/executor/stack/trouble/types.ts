import type { TestStackTrouble } from '@owlmeans/viable-common'
import type { DetachedRecordUtils } from '../../detached/types.js'
import type { TestRunLog } from '../../types.js'

/** What a stack's servers reported going wrong, read from the logs they keep in the stack's folder. */
export interface StackTroubleUtils {
  /**
   * The newest of it, the newest last: each error a server logged with its cause and the first calls of its trace, each
   * failed background job, each error nobody caught, each model call that was refused or reached nobody (part `model`).
   * The same line stands once, with a count. Bounded, and without any of `secrets`. `[]` when nothing was reported or no
   * log can be read; it never throws.
   */
  read: (logs: readonly StackLog[], secrets: readonly string[]) => Promise<TestStackTrouble[]>
}

export interface StackTroubleDeps {
  /** The tree, absolute: a trace names its files from there. */
  root: string
  readTail: DetachedRecordUtils['readTail']
  log: TestRunLog
}

/** One process's log. */
export interface StackLog {
  /** What its entries are reported under (`main:api`, `worker`). */
  part: string
  /** The log, absolute. */
  file: string
}

/** One record of a log: a line of the application's logger with what follows it, or an error nobody caught. */
export interface StackLogRecord {
  /** Absent on an uncaught error: the runtime prints no time. */
  at?: string
  /** When the line before it was written — its place among the other logs' records. */
  order: string
  level: string
  scope: string
  /** The message and its data, one line. */
  head: string
  /** The lines under the head: what the error says, then its trace. */
  under: string[]
  /** What the error was caused by, the outermost first. */
  causes: string[]
  /** A trace was read: the next error line is another one's. */
  traced: boolean
  /** A background job's failure. */
  job: boolean
  /** Nobody caught it. */
  thrown: boolean
}

/** An error as the logger writes it into a record. */
export interface StackLogError {
  name?: unknown
  message?: unknown
  stack?: unknown
  cause?: unknown
}

/** An entry while the same line may still come again. */
export interface StackTroubleEntry extends TestStackTrouble {
  order: string
  times: number
}

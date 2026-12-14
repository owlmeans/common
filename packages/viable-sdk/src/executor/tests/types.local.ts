import type { ChildProcess } from 'node:child_process'
import type { CheckJobAnswer, CheckJobKind, TestLevel } from '@owlmeans/viable-common'

/** Where one job's files are: absolute paths for this process, project-relative refs for answers. */
export interface CheckJobPaths {
  /** The job's directory (diagnostics: the shared `.viable/diag`). */
  dir: string
  log: string
  state: string
  /** The log, project-relative. */
  logRef: string
  /** A level's JUnit file, project-relative. */
  junitRef?: string
  /** A level's full report, project-relative. */
  reportRef?: string
  /** A level's artifacts directory, absolute. */
  artifacts?: string
  /** Diagnostics: the output file, project-relative. */
  outRef?: string
}

/** A job in this process's memory. */
export interface CheckJobRecord {
  jobId: string
  kind: CheckJobKind
  level?: TestLevel
  app?: string
  root: string
  paths: CheckJobPaths
  child: ChildProcess | null
  pid?: number
  startedAt: string
  deadlineAt: number
  timer: NodeJS.Timeout | null
  stopped: boolean
  timedOut: boolean
  finishing: boolean
  /** The final answer, once the job ended. */
  answer: CheckJobAnswer | null
  settled: Promise<CheckJobAnswer>
  settle: (answer: CheckJobAnswer) => void
  /** The state file's writes, chained: the final answer is never overtaken by the start's write. */
  persisting: Promise<void>
  /** The job asked the host's relay for its own token (proxied, no stack): released when it ends. */
  relayed?: boolean
}

/** What a job's state file holds — what a later process can still say about it. */
export interface CheckJobState {
  jobId: string
  kind: CheckJobKind
  level?: TestLevel
  app?: string
  pid?: number
  startedAt: string
  deadlineAt: number
  answer?: CheckJobAnswer
}

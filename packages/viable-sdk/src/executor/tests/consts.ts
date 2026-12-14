import {
  TARGET_TEST_KIT_PACKAGE, TARGET_VERIFY_DIR, TEST_ARTIFACTS_SIDECAR, TEST_LOG_TAIL_BYTES, TEST_REPORT_CASE_NAMES,
} from '@owlmeans/viable-common'

/**
 * What a refused or unsuccessful check-job command's `error` starts with: `<code>: <reason>`.
 *
 * Text and not an exception, because "an answer, never a throw" is the executor's contract: a remote
 * caller parses the same answer whether a pod or a laptop produced it, and it tells the cases apart by
 * this prefix.
 */
export enum CheckJobError {
  /** Not a job this executor runs: an unknown kind, a passed deadline, a path outside the level's folder, a malformed ref. */
  Invalid = 'check-job:invalid',
  /** No job of that id is known in this directory. */
  Unknown = 'check-job:unknown',
  /** Another test-level job is running in this directory — one at a time, because they share the test ports. */
  Busy = 'check-job:busy',
  /** The tree failed the integrity gate, so nothing in it is spawned. */
  Refused = 'check-job:refused',
  /** It cannot run here: no tests at that level, no diagnostics script, no relay for a proxied run, a stack that is not up. */
  Unavailable = 'check-job:unavailable',
  /** It ran and left nothing to report (the diagnostics script wrote no output). */
  Failed = 'check-job:failed',
}

/**
 * The argv marker of a check job's process: `--viable-check=<jobId>`. `bun test` and `bun run` both
 * ignore a flag they do not know (placed before the script name for `bun run`), so the marker never
 * reaches the target's code; a stop finds the job's processes by it after a restart.
 */
export const CHECK_JOB_MARKER = '--viable-check='

/** The module a level's preload is resolved from by default: `<this>/<level>`. */
export const TEST_KIT_PRELOAD = `${TARGET_TEST_KIT_PACKAGE}/preload`

/** Where a test-level job keeps its files: `.viable/tests/<jobId>/`. */
export const CHECK_JOB_DIR = `${TARGET_VERIFY_DIR}/tests`

/** Where a diagnostics job writes: `.viable/diag/<jobId>.json` (output), `.log`, `.job.json`. */
export const DIAG_JOB_DIR = `${TARGET_VERIFY_DIR}/diag`

/** The files of one test-level job, inside its directory. */
export const CHECK_JOB_FILES = Object.freeze({
  junit: 'junit.xml',
  log: 'output.log',
  report: 'report.json',
  state: 'job.json',
  artifacts: 'artifacts',
  /** The sidecar the kit writes into the artifacts directory when a case leaves evidence behind. */
  sidecar: TEST_ARTIFACTS_SIDECAR,
})

/** The Chromium flags an e2e process receives when the host names none. */
export const TEST_CHROMIUM_ARGS = '--disable-dev-shm-usage --disable-gpu'

/** The most UTF-8 bytes of a job's log an answer carries (`logTail`) — viable-common's `TEST_LOG_TAIL_BYTES`. */
export const CHECK_JOB_LOG_TAIL = TEST_LOG_TAIL_BYTES

/** The names of the cases a report adds for what JUnit cannot say — viable-common's `TEST_REPORT_CASE_NAMES`. */
export const CHECK_CASE_NAMES = TEST_REPORT_CASE_NAMES

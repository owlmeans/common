import { TARGET_TEST_KIT_PACKAGE, TEST_LOG_TAIL_BYTES, TEST_REPORT_CASE_NAMES } from '@owlmeans/viable-common'

/**
 * The check-job protocol both executors speak — the refusal codes, the argv marker, the job directories and
 * files — stated once in viable-common.
 */
export { CHECK_JOB_DIR, CHECK_JOB_FILES, CHECK_JOB_MARKER, CheckJobError, DIAG_JOB_DIR, TEST_CASE_TIMEOUT_MS } from '@owlmeans/viable-common'

/** The module a level's preload is resolved from by default: `<this>/<level>`. */
export const TEST_KIT_PRELOAD = `${TARGET_TEST_KIT_PACKAGE}/preload`

/** The Chromium flags an e2e process receives when the host names none. */
export const TEST_CHROMIUM_ARGS = '--disable-dev-shm-usage --disable-gpu'

/** The most UTF-8 bytes of a job's log an answer carries (`logTail`) — viable-common's `TEST_LOG_TAIL_BYTES`. */
export const CHECK_JOB_LOG_TAIL = TEST_LOG_TAIL_BYTES

/** The names of the cases a report adds for what JUnit cannot say — viable-common's `TEST_REPORT_CASE_NAMES`. */
export const CHECK_CASE_NAMES = TEST_REPORT_CASE_NAMES

/** How long a stop waits for the job's own exit handler to write its final answer. */
export const CHECK_JOB_SETTLE_MS = 5_000

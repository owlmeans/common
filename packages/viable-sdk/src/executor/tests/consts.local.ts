import { CheckJobKind, TEST_LEVELS } from '@owlmeans/viable-common'

/** The most bytes of a log read back to report on (its tail): a runaway test's output never fills memory. */
export const CHECK_JOB_LOG_READ = 4 * 1024 * 1024

/** A job id: the kind, then twelve hex digits — fixed length, so one id is never a prefix of another. */
export const CHECK_JOB_ID_PATTERN = /^(unit|integration|e2e|diagnostics)-[0-9a-f]{12}$/

/** How long a stop waits for the job's own exit handler to write its final answer. */
export const CHECK_JOB_SETTLE_MS = 5_000

/** Every job kind a start may name: the test levels, then diagnostics. */
export const CHECK_JOB_KINDS: readonly string[] = Object.freeze([...TEST_LEVELS, CheckJobKind.Diagnostics])

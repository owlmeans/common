/** The most bytes of a log read back to report on (its tail): a runaway test's output never fills memory. */
export const CHECK_JOB_LOG_READ = 4 * 1024 * 1024

/** A job id: the kind, then twelve hex digits — fixed length, so one id is never a prefix of another. */
export const CHECK_JOB_ID_PATTERN = /^(unit|integration|e2e|diagnostics)-[0-9a-f]{12}$/

/** The furthest a job's deadline may lie ahead: one timer's reach (`setTimeout` fires at once past 2³¹−1 ms). */
export const CHECK_JOB_TIMER_MAX = 2_147_483_647

/**
 * A job's own bound by what it runs, ms, whatever deadline it asked for: its start, then each test — or, of a type
 * check, each app. A test ends by itself long before its share, so only a process that hangs meets it.
 */
export const CHECK_JOB_BOUND = Object.freeze({ base: 15 * 60_000, item: 5 * 60_000 })

/** A file `bun test` runs. */
export const CHECK_JOB_TEST_FILE = /[._](test|spec)\.[cm]?[jt]sx?$/

/** One test a file declares. */
export const CHECK_JOB_TEST_CASE = /\b(?:test|it)(?:\.\w+)*\s*\(/g

/** The job a diagnostics file belongs to (`<jobId>.log`, `.job.json`, `.json` share the shared folder): its id. */
export const DIAG_JOB_FILE_ID = /^(diagnostics-[0-9a-f]{12})\./

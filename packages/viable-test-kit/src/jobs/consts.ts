/** The variable the broker's address is read from, as the target's backend reads it (`redis://[user:secret@]host[:port][/db]`). */
export const TEST_VALKEY_URL_ENV = 'VALKEY_URL'

/**
 * The variable the key prefix is read from — the test stack's own (`<run>:<level>:`), handed to every job run
 * against a stack, so a test enqueues where the stack's worker consumes.
 */
export const TEST_VALKEY_PREFIX_ENV = 'VALKEY_PREFIX'

/** How long `run` waits for a job to end, unless told otherwise. */
export const TEST_JOB_TIMEOUT_MS = 30_000

/** The service name of the kit's producer context. */
export const TEST_JOBS_SERVICE = 'viable-test-kit-jobs'

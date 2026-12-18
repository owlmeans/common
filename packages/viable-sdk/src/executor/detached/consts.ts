import { KILL_TIMEOUT, TERM_TIMEOUT } from '../consts.local.js'

/**
 * The longest one group kill waits (`DetachedRecordUtils.killGroup`): SIGTERM's grace, then SIGKILL's — what a command
 * that stops a job or a stack has to leave room for inside its deadline.
 */
export const DETACHED_KILL_BOUND_MS = TERM_TIMEOUT + KILL_TIMEOUT

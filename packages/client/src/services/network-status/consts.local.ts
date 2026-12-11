import type { NetworkCause } from './types.js'

/**
 * How long reports stay ignored after `beforeunload` — a person can still answer "Stay on this
 * page", and the page then goes on living.
 */
export const UNLOAD_GRACE_MS = 10_000

/** How a cause outranks another: the worst since the last answer is the one a notice says. */
export const CAUSE_RANK: Readonly<Record<NetworkCause, number>> = Object.freeze({ waiting: 1, retrying: 2, failed: 3 })

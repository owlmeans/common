/**
 * How long a request may stay unanswered. The API server ends an ordinary request of its own accord after a minute
 * (`--request-timeout`), so an answer that has not come by now is lost, never late.
 */
export const KLUSTER_ANSWER_MS = 65_000

/** How many times a read is asked: a lost answer says nothing of the cluster, and a read changes nothing. */
export const KLUSTER_READS = 3

/** Query flags of a request that stays open on purpose. */
export const KLUSTER_OPEN_FLAGS = ['watch', 'follow']

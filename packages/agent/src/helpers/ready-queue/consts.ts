/** How many items the ready queue runs at once when it is told nothing: one — serial, ready-ordered. */
export const DEFAULT_READY_CONCURRENCY = 1

/** The write entry that means the whole tree: an item holding it runs alone. */
export const READY_WRITES_ALL = '*'

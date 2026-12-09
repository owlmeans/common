export const HISTORY_HEADING = '# Earlier in this conversation'

export const ADVICE_HEADING = '# Where the last session left off'

/** The memory graph's tools that only read — what a read-only run keeps of `memoryGraphPlugin`. */
export const MEMORY_GRAPH_READ_TOOLS: readonly string[] = Object.freeze(['memory_index', 'memory_read'])

/** The event record's tool that only reads — what a read-only run keeps of `memoryEventsPlugin`. */
export const MEMORY_EVENTS_READ_TOOLS: readonly string[] = Object.freeze(['event_read'])

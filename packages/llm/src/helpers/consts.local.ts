/** Property names checked when a model wraps a scalar string in an object. */
export const SCALAR_KEYS = ['path', 'file', 'filename', 'name', 'value', 'source']

/** The content blocks that carry Claude's signed or encrypted thinking. */
export const THINKING_BLOCK_TYPES: readonly string[] = ['thinking', 'redacted_thinking']

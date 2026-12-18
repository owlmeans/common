import type { TestRunLog } from '../types.js'

/** A host's line callback (`LocalSlotExecutorOptions.log`): one rendered line per call. */
export interface ExecutorLogLine {
  (line: string): void
}

/**
 * The local executor's own lines, structured: a message and its fields, an error as the `error` field (the `Error`
 * itself). Never stdout: without a host's line callback every line goes through `@owlmeans/log` pinned to stderr — a
 * stdio MCP server's stdout is its protocol channel.
 */
export interface ExecutorLog extends TestRunLog {
  /** A per-command line: `debug` through `@owlmeans/log`; a host's line callback receives it like every other. */
  debug: (message: string, fields?: Record<string, unknown>) => void
}

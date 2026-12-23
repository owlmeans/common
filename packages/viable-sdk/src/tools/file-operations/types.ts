import type { ToolResult } from '../types.js'

/** The time a followed file operation is measured by — tests hand in a fake one. */
export interface FileOperationClock {
  /** Milliseconds, as `Date.now()`. */
  now: () => number
  /** Resolves after `ms` milliseconds. */
  pause: (ms: number) => Promise<void>
}

export interface FileOperationsOptions {
  /** Absent: the wall clock. */
  clock?: FileOperationClock
  /** How long a start and the reads after it may take in all (`FILE_OPERATION_ANSWER_MS` when absent). */
  boundMs?: number
}

/**
 * A cloud target's file writes and deletes, bound to ONE `ConnectorApi` (`fileOperationsToolOf(api)`).
 *
 * `write` and `remove` START the change (`connect.files.write` / `connect.files.removal`) and follow
 * it with held reads of `connect.files.operation` until a verdict or the answer bound, then answer as
 * the tool does: a saved change exactly as the released save answers it, a refusal THROWN as its own
 * class (rebuilt from its marshalled form, so the tool boundary phrases it as it phrases the released
 * save's), a change still running or lost as an answer naming the operation — never an error that
 * would make the caller write again. A platform older than the start routes (a 404 that names no
 * incident) or an implementation without the members is answered by the released `files.save` /
 * `files.remove` with the same arguments; the API remembers it. A start that answered is never
 * repeated on the released route.
 */
export interface FileOperationsTool {
  /** `write_file`: the whole content of one file written. */
  write: (projectId: string, path: string, content: string) => Promise<ToolResult>
  /** `delete_file`: one file deleted. */
  remove: (projectId: string, path: string) => Promise<ToolResult>
  /**
   * `file_operation_status`: one read of an operation, held up to `wait` seconds — the operation as
   * structured output and one sentence for its state. A platform without the route answers that it
   * keeps no operations.
   */
  status: (projectId: string, operation: string, wait?: number) => Promise<ToolResult>
  /** Whether the platform serves the start routes: `true` once one answered, `false` once one was missing, `null` before any was asked. */
  supported: () => boolean | null
}

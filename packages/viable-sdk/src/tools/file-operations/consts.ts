import { FileWriteState } from '@owlmeans/viable-common'

/**
 * The longest `write_file` and `delete_file` follow a started file operation before they answer, from
 * their call on, in milliseconds. Under the tool deadline (`TOOL_DEADLINE_MS`, 45 s) with room for the
 * start's round trip, and under the delegated mode's handover wait (`HANDOVER_WAIT_MS`, 40 s): every
 * read is planned to END inside it (its hold plus `FILE_OPERATION_HOP_MARGIN_MS`), so a slow platform
 * is answered with the operation still running — never with the tool's own timeout.
 */
export const FILE_OPERATION_ANSWER_MS = 35_000

/** A read answered faster than this was not held, so the next waits {@link FILE_OPERATION_PAUSE_MS} first. */
export const FILE_OPERATION_FAST_MS = 1_000

/** The rest after an unheld or failed read, so a platform that answers at once is not asked in a hot loop. */
export const FILE_OPERATION_PAUSE_MS = 1_000

/** The states that end an operation's following: the three verdicts, and `expired` (no record is kept). */
export const FILE_OPERATION_SETTLED: ReadonlySet<string> = new Set<string>([
  FileWriteState.Saved, FileWriteState.Failed, FileWriteState.Lost, FileWriteState.Expired,
])

/** The tool that reads one file operation — named in every answer that leaves one running. */
export const FILE_OPERATION_STATUS_TOOL = 'file_operation_status'

/** What `file_operation_status` answers on a platform older than the operation route. */
export const FILE_OPERATIONS_UNSUPPORTED = 'This platform keeps no record of file operations yet: write_file and'
  + ' delete_file answer when they are done there. read_file shows what a file holds.'

/** The build warning a saved change carries when its rebuild failed and the platform said no more. */
export const FILE_BUILD_FAILED_UNSAID = 'The preview rebuild failed.'

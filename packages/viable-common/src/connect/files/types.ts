import type { SpecCategory } from '../../ba/consts.js'
import type { MetadataListKind } from '../../metadata/consts.js'
import type { FileOperationKind, FileWriteBuild, FileWriteState } from '../consts.js'

/** One file of a cloud target's tree, addressed by its path relative to the project root. */
export interface ConnectFileQuery {
  path: string
}

/** A file read from a cloud target. */
export interface ConnectFileContent {
  path: string
  content: string
}

/** A whole-file write: the content replaces whatever the file held. */
export interface ConnectFileSaveBody {
  path: string
  content: string
}

/**
 * What a write or a delete did. The platform rebuilds the preview after either; a build that failed
 * leaves the last good preview serving and says why on `buildWarning` — the file change itself stands.
 */
export interface ConnectFileWritten {
  path: string
  buildWarning?: string
}

/**
 * Which of the project's metadata documents to list: `stories` (the story documents), `meta` (the
 * specifications beside the sources, narrowed by `category`) or `all` (everything under `docs/` and
 * `.agents/` plus the specifications beside the sources).
 */
export interface ConnectFileMetaQuery {
  kind: MetadataListKind
  category?: SpecCategory
}

/**
 * One file operation — a write (`connect.files.write`) or a delete (`connect.files.removal`) started
 * and answered at once, then read back by its id (`connect.files.operation`) until it reaches a
 * verdict: `saved`, `failed` or `lost`; `expired` when no record of it is kept.
 */
export interface ConnectFileOperation {
  /** The operation's id — what `connect.files.operation` reads it by. */
  operation: string
  /** A write or a delete; absent on `expired` (no record tells it any more). */
  kind?: FileOperationKind
  /** The file's path; absent on `expired` (no record tells it any more). */
  path?: string
  state: FileWriteState
  /**
   * Whether the file was changed: `true` from `building` on and on `saved`, `false` on `failed`; on
   * `lost` it tells whether the agent had changed the file before it stopped.
   */
  written?: boolean
  /** `saved` only: how the preview rebuild ended. */
  build?: FileWriteBuild
  /** `saved` with a failed rebuild: why — the last good preview keeps serving, the change stands. */
  buildWarning?: string
  /** `failed` only: the typed refusal, marshalled (`content-refused:<category>`, …), or `''` (an internal failure). */
  error?: string
  /** ISO time of the last change of the operation; absent on `expired`. */
  updatedAt?: string
}

/** Addresses one file operation of a project (`connect.files.operation`). */
export interface ConnectFileOperationParams {
  id: string
  operation: string
}

/**
 * `connect.files.operation`'s query: how long the read may hold for the operation to leave its state,
 * in seconds — at most `CONNECT_FILE_OPERATION_WAIT_SEC`; `0` or absent reads at once.
 */
export interface ConnectFileOperationQuery {
  wait?: number
}

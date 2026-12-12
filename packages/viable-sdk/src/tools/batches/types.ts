import type { UploadInput } from '@owlmeans/client-upload'
import type { UploadedFile, UploadSession } from '@owlmeans/upload'
import type { MaterialsBatchKind, MaterialsBatchView } from '@owlmeans/viable-common'
import type { MaterialOutcome, MaterialsSent } from '../materials/types.js'
import type { ToolDeps } from '../types.js'

/** The files a batch tool was given, read off the disk and prechecked against the batch kind's policy. */
export interface BatchFiles {
  /** The inputs the kind's policy admits, in order. */
  admitted: UploadInput[]
  /** What will not be sent: the paths not readable here and the files the precheck refused. */
  before: MaterialOutcome[]
}

/**
 * How the batch tools — a card's files, a request's, a steering message's — read the disk, send files
 * into a batch and put a batch into words. Every batch member reached through `deps.api.batches`.
 */
export interface BatchesToolHelper {
  /**
   * Inputs for every path given (folders walked, links never followed; relative paths resolved against
   * `base`), prechecked against `MATERIALS_BATCH_POLICIES[kind]` — nothing is sent.
   */
  prepare: (paths: string[], base: string | undefined, kind: MaterialsBatchKind) => Promise<BatchFiles>
  /**
   * Send the admitted inputs into an open batch, then seal it. Never throws: every file is an outcome, and a
   * refused seal is `sealed: false` with its phrase as `error`.
   */
  send: (deps: ToolDeps, batchId: string, inputs: UploadInput[]) => Promise<MaterialsSent>
  /** The outcomes in the kind's own limits. */
  renderOutcomes: (kind: MaterialsBatchKind, outcomes: MaterialOutcome[]) => string
  /**
   * A card's batch as `card_materials` answers it — where it stands, each file with its purpose, status and
   * reason, whether its text is read for references, what became of its links, research requests and
   * packages, the documents generated from them, and when it is read; `null` is a card nothing was attached to.
   */
  renderBatch: (owner: string, view: MaterialsBatchView | null) => string
  /** A path as a batch names its files: normalized as the upload normalizes it (`./shots/a.png` is `shots/a.png`). */
  pathOf: (path: string) => string
  /** The file of the batch's upload session at `path` (relative to the batch, as `card_materials` prints it), or `null`. */
  fileOf: (session: UploadSession, path: string) => UploadedFile | null
}

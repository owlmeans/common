import type { UploadPolicy } from '@owlmeans/upload'
import type { MaterialsBatchKind } from '../consts.js'
import type { MaterialsLimits, MaterialsLinkLimits } from '../types.js'

/**
 * The names and limits of a batch — the files, links, research requests and packages a person
 * attaches to a work card, a free-flight request or a steering message after the initialization.
 *
 * Pure: every name it builds is a safe storage segment, so an owner id or a card code can never
 * escape its folder — a value that is not one is refused with a `SyntaxError`, as is a kind this
 * version does not know.
 */
export interface MaterialsBatchHelper {
  /** The kind's upload limits (`MATERIALS_BATCH_LIMITS`). */
  limitsOf: (kind: MaterialsBatchKind) => Readonly<MaterialsLimits>
  /** The kind's references budget (`MATERIALS_BATCH_LINK_LIMITS`) — all zero for a steering message. */
  linkLimitsOf: (kind: MaterialsBatchKind) => Readonly<MaterialsLinkLimits>
  /** The kind's upload policy (`MATERIALS_BATCH_POLICIES`). */
  policyOf: (kind: MaterialsBatchKind) => Readonly<UploadPolicy>
  /** The `purpose` segment of the batch's storage scope — `card-<id>`, `request-<id>`, `steer-<id>`. */
  purposeOf: (kind: MaterialsBatchKind, ownerId: string) => string
  /** The `purpose` segment of the batch's research scope — `<purpose>-research`. */
  researchPurposeOf: (kind: MaterialsBatchKind, ownerId: string) => string
  /**
   * The prefix of the batch's rows in the `project-material` catalogue — `cards/<id>`,
   * `requests/<id>`, `steers/<id>`; a row's path is `<prefix>/<path in the batch>`.
   */
  prefixOf: (kind: MaterialsBatchKind, ownerId: string) => string
  /**
   * A row's path relative to its batch — the `<prefix>/<ownerId>/` the platform wrote stripped; any
   * other path (a new project's own file) is answered as it is.
   */
  relativeOf: (path: string) => string
  /** A card's documents folder in the workload — `docs/materials/cards/<CODE>`. */
  cardDirOf: (code: string) => string
  /** Whether a card in this status may change its batch (`MATERIALS_BATCH_EDITABLE_STATUSES`: planned, failed). */
  editableStatus: (status: string) => boolean
}

import type {
  MATERIAL_PLATFORM_KEYS, MaterialGeneratedKind, MaterialLinkIntent, MaterialPurpose, MaterialRemoval, MaterialStatus,
  MaterialUseBy, MaterialsBatchKind, MaterialsBatchState, ReferenceLinkStatus, ReferenceOrigin, ReferencePackageStatus,
  ReferencePackageVerdict, ReferenceResearchStatus,
} from './consts.js'

// Kept as a type: a subset of an enum.
/** The origins a link or a research request may have (`REFERENCE_ASKED_ORIGINS`) — never a fetched link. */
export type ReferenceAskedOrigin = ReferenceOrigin.Prompt | ReferenceOrigin.Specification | ReferenceOrigin.Ideas
  | ReferenceOrigin.Card | ReferenceOrigin.Request

/** The upload limits — see `MATERIALS_LIMITS`. */
export interface MaterialsLimits {
  /** Files in the expanded set. */
  files: number
  /** Raw bytes of one file. */
  fileBytes: number
  /** Raw bytes of the whole expanded set. */
  totalBytes: number
}

/** The references budget of one project — see `MATERIALS_LINK_LIMITS`. */
export interface MaterialsLinkLimits extends MaterialsLimits {
  /** Links admitted (a folder counts as one). */
  links: number
  /** Online research requests. */
  research: number
  /** Results opened per research request. */
  researchResults: number
  /** Package skills written. */
  skills: number
}

/**
 * Where a fetched file came from — `details.link` of its catalogue row. Ownership decides what a
 * file may become: a file that is not the person's own is never a brand mark or a hero, and is
 * placed with the originals, never among the public assets.
 */
export interface MaterialLinkDetails {
  /** The URL the file was fetched from (the file's own, not the link's, for a bundle part). */
  url: string
  /** The ledger id of the link it was fetched for. */
  linkId: string
  intent: MaterialLinkIntent
  /** The person's own (a Drive/S3/direct file, or a page the prompt calls theirs). */
  own: boolean
  /** The page the design follows first among several. */
  primaryDesign?: boolean
  /** The html path an asset was fetched to complete — it inherits that page's ownership. */
  completes?: string
}

/** One link of `references.json`. */
export interface ReferenceLink {
  /** Stable: a digest of the normalized URL (`referencesLedgerHelper.linkIdOf`). */
  id: string
  /** As the person wrote it. */
  url: string
  /** `referenceScanHelper.normalize(url)`. */
  normalized: string
  intents: MaterialLinkIntent[]
  /** The person's own — see `MaterialLinkDetails.own`. */
  own: boolean
  /** The person's words about it, quoted. */
  instruction?: string
  origin: ReferenceAskedOrigin
  status: ReferenceLinkStatus
  /** Why it was skipped, refused or failed — short and safe to show. */
  reason?: string
  /** Its `links/<nn>-<slug>` folder in the materials scope. */
  folder?: string
  /** Files kept for it. */
  files?: number
  /** Their raw bytes. */
  bytes?: number
  /** The workload paths of the documents written from it. */
  docs?: string[]
}

/** One online research request of `references.json`. */
export interface ReferenceResearch {
  /** Stable: a digest of the normalized query (`referencesLedgerHelper.researchIdOf`). */
  id: string
  query: string
  /** The person's words, quoted. */
  instruction?: string
  origin: ReferenceAskedOrigin
  status: ReferenceResearchStatus
  reason?: string
  /** The workload path of its report. */
  doc?: string
  /** Pages the report cites. */
  sources?: number
  /** What the research could not establish. */
  gap?: string
}

/** One named package of `references.json`, keyed by its name. */
export interface ReferencePackage {
  /** The npm name (`@tanstack/react-query`). */
  name: string
  origin: ReferenceOrigin
  verdict?: ReferencePackageVerdict
  /** Why the verdict, short phrases. */
  reasons?: string[]
  /** The far more popular package this one imitates. */
  lookalikeOf?: string
  /** Its skill name (`materialPathHelper.skillNameOf`). */
  skill?: string
  status: ReferencePackageStatus
  reason?: string
}

/**
 * `docs/materials/references.json` — every link, research request and named package of a project
 * with where it stands. Written by the links pipeline; the source of the remaining budget.
 */
export interface ReferencesLedger {
  version: number
  links: ReferenceLink[]
  research: ReferenceResearch[]
  packages: ReferencePackage[]
  /** ISO time of the last write. */
  updatedAt?: string
}

/** Rows merged into a ledger — see `ReferencesLedgerHelper.merge`. */
export interface ReferencesLedgerPatch {
  links?: ReferenceLink[]
  research?: ReferenceResearch[]
  packages?: ReferencePackage[]
  updatedAt?: string
}

/** What the files fetched for links actually hold, counted from the catalogue rows. */
export interface ReferenceStored {
  files: number
  bytes: number
}

/** A references budget — what is used, or what remains of `MATERIALS_LINK_LIMITS`. */
export interface ReferenceUsage {
  links: number
  files: number
  bytes: number
  research: number
  skills: number
}

/** What `referenceScanHelper.scan` found in a text. */
export interface ReferenceScan {
  /** Distinct normalized http(s) and `s3://` URLs, in order of appearance. */
  links: string[]
  /** A research cue is present ("search online", "найди в интернете", …). */
  research: boolean
}

/** One generated document listed by `docs/materials/index.md`. */
export interface MaterialGeneratedDoc {
  /** Its workload path (`docs/materials/research/lead-scoring.md`). */
  path: string
  title: string
  kind: MaterialGeneratedKind
}

/** One use the project makes of a material. */
export interface MaterialUse {
  /**
   * Where it is used — a `MaterialUseTarget` value (`logo`, `favicon`, `hero-image`, `theme`, …) or
   * a newer one; open on purpose, see `MaterialUseTarget`.
   */
  target: string
  by: MaterialUseBy
  /** What established the use: `'prompt'` or the path of the material that cites this one. */
  source?: string
  note?: string
}

/**
 * What the analysis found out about one file. Open: a field nobody declared yet is kept, so a newer
 * agent's finding survives an older platform. Numbers are plain numbers (a stored number is a double).
 */
export interface MaterialDetails {
  width?: number
  height?: number
  pages?: number
  language?: string
  /** Seconds. */
  duration?: number
  /** Colours in CSS notation, most prominent first. */
  palette?: string[]
  /** Where a fetched file came from — read it with `materialLinkOf`. */
  link?: MaterialLinkDetails
  [key: string]: unknown
}

/**
 * One catalogued file, as the platform's `project-material` resource stores it.
 *
 * Platform ids are plain strings here: this package is runtime-free and the browser imports it.
 */
export interface ProjectMaterialRecord {
  id?: string
  projectId: string
  /** The organization's record id — never on the wire. */
  entityId: string
  slotId: string
  /**
   * The storage scope claimed for the upload (`<entitySlug>/<slotId>/new-project`). Claimed once,
   * stored on the slot and on every record, read back — never recomputed.
   */
  scope: string
  /** The original relative path, folders kept (`brand/logo.svg`). */
  path: string
  /** The file name (the last segment of `path`). */
  name: string
  /** Raw bytes. */
  size: number
  mime?: string
  /** The `@owlmeans/file-inspector` `FileKind` value the bytes were verified as. */
  kind?: string
  /** Hex SHA-256 of the bytes. */
  digest?: string
  /** The archive path this file was unpacked from. */
  from?: string
  status: MaterialStatus
  /** Why it was removed or rejected. */
  reason?: MaterialRemoval
  purpose?: MaterialPurpose
  /** One or two sentences about the content, written by the analysis. */
  description?: string
  details?: MaterialDetails
  uses?: MaterialUse[]
  /** The path of its markdown analogue under `docs/materials/`, when one was written. */
  transcript?: string
  /** The workload path it was placed at. */
  placedAt?: string
  /**
   * The batch the row belongs to — a work card's, a free-flight request's or a steering message's;
   * its `path` is then `<prefix>/<ownerId>/<path in the batch>`. Absent: the project's own
   * new-project files.
   */
  batch?: MaterialsBatchRef
  createdAt: Date
  updatedAt?: Date
}

/** Kept as a type: a union of the record keys that belong to the platform. */
export type MaterialPlatformKey = typeof MATERIAL_PLATFORM_KEYS[number]

/**
 * A catalogue entry in the target's `docs/materials/index.md`: the record without the platform's
 * ids, storage scope and timestamps.
 */
export interface MaterialIndexEntry extends Omit<ProjectMaterialRecord, MaterialPlatformKey> {}

/** The JSON frontmatter of `docs/materials/index.md`. */
export interface MaterialIndexDocument {
  version: number
  entries: MaterialIndexEntry[]
  /** Present only when the index lists generated documents. */
  generated?: MaterialGeneratedDoc[]
}

/** Which entries a reader wants — see `MaterialIndexHelper.relevant`. */
export interface MaterialRelevanceQuery {
  /** Entries classified with one of these purposes. */
  purposes?: MaterialPurpose[]
  /** Texts (a message, a prompt) — an entry whose name or path occurs in one of them is wanted. */
  mentions?: string[]
}

/** The batch a `project-material` row belongs to — `ProjectMaterialRecord.batch`. */
export interface MaterialsBatchRef {
  kind: MaterialsBatchKind
  /** The batch record's id. */
  id: string
}

/**
 * The files fetched for a batch's links, counted apart from its uploaded files — the same four
 * counts as a new project's (`slot.materials.links` on the platform).
 */
export interface MaterialsBatchLinks {
  /** Links whose files were ingested (each link once). */
  links: number
  /** Fetched files kept (not rejected, not removed). */
  files: number
  /** Their raw bytes. */
  bytes: number
  /** Fetched files the intake refused. */
  rejected: number
}

/**
 * One batch as the platform's `project-material-batch` resource stores it — unique per
 * `{ projectId, kind, ownerId }`; its files are `project-material` rows carrying `batch`.
 *
 * Platform ids are plain strings and dates are `Date`, like every platform record.
 */
export interface MaterialsBatchRecord {
  id?: string
  projectId: string
  /** The organization's record id — never on the wire. */
  entityId: string
  slotId: string
  kind: MaterialsBatchKind
  /** The card's id for a card batch; the batch's own id for a request or a steering message. */
  ownerId: string
  /**
   * The storage scope `<entitySlug>/<slotId>/<purpose>` (`materialsBatchHelper.purposeOf`). Claimed
   * once, stored here and on every row, read back — never recomputed.
   */
  scope: string
  /** The transient research scope (`materialsBatchHelper.researchPurposeOf`) — claimed and kept like `scope`. */
  researchScope: string
  state: MaterialsBatchState
  /** The owner's text is read for links, "search online" requests and packages at its start. */
  readReferences: boolean
  /** Uploaded files received and kept (not rejected, not removed) — fetched ones count in `links`. */
  files: number
  /** Their raw bytes. */
  bytes: number
  /** Files the upload refused. */
  rejected: number
  links: MaterialsBatchLinks
  /** One more for every admitted change (a file, a removal, the references switch). */
  generation: number
  /** The `generation` the last analysis read; equal to it means nothing changed since. */
  analysedGeneration?: number
  analysedAt?: Date
  /** A digest of what the last analysis read. */
  analysedDigest?: string
  /** When the keepers were placed into the workload. */
  placedAt?: Date
  /** When the disposable files were deleted (bucket and agent tmp). */
  disposedAt?: Date
  /** Why the batch `failed`, short and safe to show. */
  lastError?: string
  createdAt: Date
  updatedAt?: Date
}

/**
 * A batch as the browser and a connector read it — no platform ids, no scopes; dates as ISO strings.
 * `entries` are the batch's rows as index entries, their paths relative to the batch.
 */
export interface MaterialsBatchView {
  id: string
  kind: MaterialsBatchKind
  ownerId: string
  state: MaterialsBatchState
  readReferences: boolean
  files: number
  bytes: number
  rejected: number
  links?: MaterialsBatchLinks
  analysedAt?: string
  disposedAt?: string
  lastError?: string
  /** Every row of the batch — accepted, rejected and removed alike — by path relative to the batch. */
  entries: MaterialIndexEntry[]
  /** The batch's own references ledger; absent before its links were read. */
  ledger?: ReferencesLedger
  /** The documents generated from the batch's references; absent when none. */
  generated?: MaterialGeneratedDoc[]
}

/** One owner's batch on the card board — the paperclip's read. */
export interface MaterialsBatchSummary {
  ownerId: string
  kind: MaterialsBatchKind
  state: MaterialsBatchState
  /** Uploaded files kept. */
  files: number
  /** Links whose files were ingested (`MaterialsBatchRecord.links.links`). */
  links: number
}

/** One card of `docs/materials/cards.json`. */
export interface MaterialsCardsMapEntry {
  /** The card's planning id. */
  id: string
  /** The card's code (`US-ABCDE`). */
  code: string
  /** Its documents folder — `docs/materials/cards/<CODE>` (`materialsBatchHelper.cardDirOf`). */
  dir: string
}

/** `docs/materials/cards.json` — where each card's kept documents live, written at placement. */
export interface MaterialsCardsMap {
  version: number
  cards: MaterialsCardsMapEntry[]
}

import type { EvidenceRef } from '../acceptance/types.js'

// Kept as types: closed string unions, written as literals by every producer.
/**
 * Why a criterion or a requirement is not met: two requirements or a design disagree (`conflict`), a
 * capability the card needs is not available (`capability`), an artifact the work needs is missing
 * (`missing-artifact`), a test fails after the run's repair rounds (`failing-test`), the person must
 * decide (`decision-needed`), or the work stopped progressing (`stall`).
 */
export type GapKind = 'conflict' | 'capability' | 'missing-artifact' | 'failing-test' | 'decision-needed' | 'stall'

/** `open` until fixed (the evidence then proves it) or waived by the person. */
export type GapStatus = 'open' | 'fixed' | 'waived'

/** Who last wrote the gap: the engine (a run, its restoration) or a person (a reported gap, a waiver). */
export type GapAuthor = 'engine' | 'person'

/** Where the unmet part lives — the slice that owns it and the files and symbols it concerns. */
export interface GapOwner {
  /** The slice key of the build run that owns it. */
  slice?: string
  files: string[]
  symbols: string[]
}

/**
 * One thing a card does not do yet, named honestly instead of hidden in a warning.
 *
 * A person edits `proposedFix` and `note`, waives an open gap and reports one of their own; a gap is
 * never deleted.
 */
export interface Gap {
  /** `G<n>`, unique in the card. */
  id: string
  /** The criterion it leaves unmet, by id (card-local). */
  criterion?: string
  /** The stated requirement it leaves unmet, by id. */
  requirement?: string
  kind: GapKind
  /** What shows it — failing tests, findings, diagnostics, a person's report. */
  evidence: EvidenceRef[]
  owner?: GapOwner
  /** What would close it, in the person's language. */
  proposedFix?: string
  status: GapStatus
  /** A person's note. */
  note?: string
  by?: GapAuthor
}

/** The `gaps` document of a card. */
export interface CardGapsDocument {
  version: number
  gaps: Gap[]
}

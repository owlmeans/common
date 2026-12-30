import type { EvidenceRef, VerifyMethod } from '../acceptance/types.js'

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

/** Who REPORTED the gap: the engine (a run, its restoration) or a person. An edit never changes it — `Gap.editedBy` says that. */
export type GapAuthor = 'engine' | 'person'

/** Who rewrote a gap's words after it was reported. Only a person's edit is marked. */
export type GapEditor = 'person'

/**
 * What a restoration would do about a gap: enter its slice again (`reenter`), reword or add a criterion
 * (`amend-criteria`), reword a stated requirement (`amend-requirements`), change the design (`amend-design`), or
 * suggest a waiver (`waive`). The person decides criteria, requirements and waivers; the rest needs no answer.
 */
export type GapFixKind = 'reenter' | 'amend-criteria' | 'amend-requirements' | 'amend-design' | 'waive'

/** The person's answer to a gap's question: take the proposed change, waive, or leave the gap for later. */
export type GapAnswer = 'accept' | 'waive' | 'keep'

/**
 * What a person's gap that names no criterion lacks before it can be worked on: any meaning at all (`empty`), what they
 * expected to see happen (`outcome`), where in the application (`place`), who does it (`actor`), an example of the
 * values or the case (`example`), or a part of the card that builds it (`scope` — a container whose members carry the work).
 */
export type GapHint = 'empty' | 'outcome' | 'place' | 'actor' | 'example' | 'scope'

/**
 * What produced a gap: a finding of an audit or a review (`finding`), the agent's check in the running app (`check`), a
 * test (`test`), a capability nothing provides (`capability`), a design that disagrees with itself or with what was asked
 * (`design`), a part no run built (`unbuilt`), a service that did not answer (`outage`), a decision the person has to
 * take (`decision`) — or the agent itself, which tried, went in a circle and closed it (`circle`).
 */
export type GapCauseKind = 'finding' | 'check' | 'test' | 'capability' | 'design' | 'unbuilt' | 'outage' | 'decision' | 'circle'

/** Why a gap is there. Only the engine writes it. */
export interface GapCause {
  kind: GapCauseKind
  /** One or two plain sentences saying what produced the gap. */
  text: string
  /** The address of the evidence, or of the finding rule, behind it. */
  ref?: string
  /** The id of ANOTHER gap of the same card this one waits for — its criterion cannot be checked, or met, before that one is closed: it is shown under it (`gapTextHelper.groups`). */
  root?: string
}

/** Where the unmet part lives — the slice that owns it and the files and symbols it concerns. */
export interface GapOwner {
  /** The slice key of the build run that owns it. */
  slice?: string
  files: string[]
  symbols: string[]
}

/** One answer a {@link GapQuestion} offers. */
export interface GapAnswerOption {
  value: GapAnswer
  label: string
}

/**
 * What the person must decide before a gap is worked on. It waits on the gap, never in a run: an open question holds
 * neither the project nor the card, and is answered whatever the agent works on.
 */
export interface GapQuestion {
  /** Names the question in an answer: `restore:<card>:<proposal>`. */
  id: string
  text: string
  context?: string
  options: GapAnswerOption[]
  askedAt: string
  /** Absent while the question is open. */
  answer?: GapAnswer
  answeredAt?: string
}

/** One structured design change of an `amend-design` proposal, as the engine's design tool takes it. */
export interface GapDesignPatch {
  /** The amendment it was staged as — patches are applied in the order of their ids. */
  id: string
  patch: Record<string, unknown>
}

/**
 * What a restoration proposed for a gap, kept on it until a run works on it. Only the engine writes it, and the
 * person's answer goes through the platform's answer route — never through an edit of the document.
 */
export interface GapProposal {
  /** `P<cycle>.<gap>`. */
  id: string
  kind: GapFixKind
  /** The change, in words. */
  change: string
  reason: string
  criterion?: string
  requirement?: string
  /** An `amend-criteria` that adds a criterion: `change` is its statement. */
  adds?: boolean
  /** How the changed or added criterion is proved from now on. */
  verify?: VerifyMethod[]
  /** The flow-contract hop a design change is about. */
  hop?: string
  patches?: GapDesignPatch[]
  /** Why its slice is entered again once the fix is applied; absent — no slice is. */
  reentry?: string
  /** The slice that owns the fix — gaps of one slice are built together. */
  slice?: string
  /**
   * An `amend-criteria` that adds the criterion induced from a person's gap naming none (`gapInductionHelper`): a
   * temporary criterion under the gap's own id, never asked — the gap is the person's request already.
   */
  induced?: boolean
  /** Absent when the fix needs no answer. */
  question?: GapQuestion
}

/**
 * What a restoration made of a person's gap that names no criterion — the temporary criterion it worked as, or the hint
 * of what the person should add to have it worked on. Only the engine writes it; a person's edit never touches it.
 */
export interface GapInduction {
  /** The digest of the note and the proposed fix it was read from (`gapInductionHelper.digestOf`): another text — read again. */
  of: string
  /** The induced criterion's id — the gap's own (`G3`, `F2.G3`). */
  criterion?: string
  /** Its statement, as the person reads it beside the gap. */
  statement?: string
  /** What the note lacks to be worked on; absent once a criterion was induced. */
  hint?: GapHint
  /** When it was written (ISO). */
  at: string
}

/**
 * One thing a card does not do yet, named honestly instead of hidden in a warning.
 *
 * A person edits `proposedFix` and `note`, waives an open gap, reports one of their own and removes a FIXED
 * one; a start of Fix gaps removes the ones fixed before it. An open or a waived gap is never removed.
 *
 * A gap is read with four texts — `title`, `cause`, `proposedFix` and `note`; the ones it was stored without are filled
 * by `gapTextHelper.complete` — but for the fix and the note of a gap a person edited (`editedBy`).
 */
export interface Gap {
  /** `G<n>`, unique in the card. */
  id: string
  /** The gap in a few words. Only the engine writes it. */
  title?: string
  cause?: GapCause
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
  /** A person rewrote this gap's proposed fix or note; the engine keeps those words, a text they emptied included. */
  editedBy?: GapEditor
  /** What the last restoration proposed and nothing has worked on yet, with the person's question when there is one. */
  proposal?: GapProposal
  /** A person's gap naming no criterion: the criterion induced from it, or the hint of what it lacks. */
  induction?: GapInduction
}

/** The `gaps` document of a card. */
export interface CardGapsDocument {
  version: number
  gaps: Gap[]
  /**
   * The highest `G<n>` this document ever gave — an id stays given after its gap is removed (`gapIdHelper`).
   * Absent while the highest id it holds says it.
   */
  issued?: number
}

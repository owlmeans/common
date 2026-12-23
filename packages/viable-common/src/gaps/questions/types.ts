import type { CardGapsDocument, Gap, GapAnswer } from '../types.js'

/**
 * The one reading of what waits for the person and what a run may work on, shared by the engine's restoration, the
 * platform's answer route and the board.
 *
 * A fix is worked on as soon as nothing it needs is missing: it is decided — it needs no answer, or the person took the
 * change or the waiver — and no open question shapes it. An open question holds back only the fixes of its own slice,
 * criterion or requirement, and only when it asks about a change of criteria or requirements: a waiver shapes nothing.
 * Every other fix is due while questions wait.
 */
export interface GapQuestionHelper {
  /**
   * A question's id. The moment it was asked at (ISO) makes it that question alone: an answer to an earlier proposal of
   * the gap never lands on it. Without one — the part every asking of that proposal shares.
   */
  idOf: (card: string, proposal: string, at?: string) => string
  /** The card a question id names; `null` for any other id. */
  cardOf: (question: string) => string | null
  /** An open gap whose question has no answer yet. */
  waiting: (gap: Gap) => boolean
  /** An open gap whose fix is decided: it needs no answer, or the person took the change or the waiver. */
  decided: (gap: Gap) => boolean
  /** An open gap decided by the person's answer. */
  acting: (gap: Gap) => boolean
  /** An open gap the person left for later. */
  kept: (gap: Gap) => boolean
  /** The gaps whose question waits — of `scope` (gap ids) alone when given. */
  open: (document: CardGapsDocument | null | undefined, scope?: readonly string[]) => Gap[]
  /**
   * The gaps a run may work on now: every decided gap no open question shapes (a question of a shaping kind,
   * `GAP_SHAPING_FIXES`, on the same criterion or requirement, or on the same slice unless it only adds a criterion;
   * a waiver fix is never shaped). Taken within
   * `scope` when given; a question outside it still holds back the fixes it shapes.
   */
  due: (document: CardGapsDocument | null | undefined, scope?: readonly string[]) => Gap[]
  /**
   * The document with the answers recorded. An answer is refused when nothing asks that question, the question does
   * not offer it, or — with `settled` — it was answered with work to do, which a run may be doing. Pure.
   */
  answer: (document: CardGapsDocument, answers: readonly GapQuestionAnswer[], options: GapAnswerOptions) => GapAnswering
  /**
   * The document without the engine's parts of its gaps — their proposals and inductions — what a person edits, so an
   * answer or an induction recorded meanwhile is no clash. Pure.
   */
  withoutProposals: (document: CardGapsDocument) => CardGapsDocument
  /** `document` with each gap's proposal and induction as `stored` holds them. Pure. */
  withProposalsOf: (document: CardGapsDocument, stored: CardGapsDocument | null | undefined) => CardGapsDocument
}

/** One answer, by its question. */
export interface GapQuestionAnswer {
  question: string
  answer: GapAnswer
}

export interface GapAnswerOptions {
  /** When the answers were given (ISO). */
  at: string
  /** The card runs: an answer that gave work is no longer changed. */
  settled?: boolean
}

/** What recording the answers left. */
export interface GapAnswering {
  document: CardGapsDocument
  /** The gaps answered. */
  answered: string[]
  /** The questions refused, by id. */
  refused: string[]
}

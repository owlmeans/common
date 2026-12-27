import type { AcceptanceDocument } from '../../acceptance/types.js'
import type { CardGapsDocument } from '../../gaps/types.js'
import type { ViableTestPhase } from '../consts.js'
import type { ViableTestFrom, ViableWorkTally } from '../types.js'

/** The fields a verification reading looks at — any card's, as stored. */
export interface ViableVerificationSource {
  fields?: Record<string, unknown> | null
}

/**
 * How a work card is verified: whether its run carries browser tests, where a test run returns it and what a
 * test start asks the run to do. One reading for the rules, the runs' terminals, the board and the connector.
 */
export interface WorkVerificationHelper {
  /** The project's own default for browser tests (`fields.verification.e2e`), else the platform's (`true`). */
  defaultOf: (project?: ViableVerificationSource | null) => boolean
  /**
   * Whether the card's run carries browser tests: its own `fields.e2e` (the start stamped it), else the
   * project's default, else `true`.
   */
  e2eOf: (card?: ViableVerificationSource | null, project?: ViableVerificationSource | null) => boolean
  /**
   * Where a test run that starts from `status` returns the card when it ends without a verdict: the status
   * itself for `developed`, `completed` and `gaps`; `developed` for `in-progress` and `fixing-gaps` (the
   * development's or the restoration's own hand-over, `test`); `undefined` for anything else.
   */
  testFromOf: (status?: string | null) => ViableTestFrom | undefined
  /** The card's recorded `fields.testFrom`, when it holds a valid one. */
  recordedTestFromOf: (card?: ViableVerificationSource | null) => ViableTestFrom | undefined
  /**
   * What a test run set going by `transition` from `status` does: Write tests `author`, Run tests `run`,
   * Explore `explore`, a developed card's Start `auto`; `undefined` for a move that starts no test run.
   */
  phaseOf: (transition?: string | null, status?: string | null) => ViableTestPhase | undefined
  /**
   * The counters a run terminal writes as the card's `fields.tally`, read off its documents: every flow's
   * criteria (`criteria`) but those induced from a person's gap (`AcceptanceCriterion.gap` — the gap counts, a temporary
   * criterion never does), the met ones among them (`passing` — `CRITERION_MET_STATUSES`: passing or waived) and
   * the open gaps (`gaps`), with the ones waiting for the person's answer (`questions`, only when there are any). An
   * absent document counts nothing. Pure.
   */
  tallyOf: (acceptance?: AcceptanceDocument | null, gaps?: CardGapsDocument | null) => ViableWorkTally
  /**
   * The card's recorded `fields.tally`, when it holds three non-negative integers (`passing` capped at
   * `criteria`); `undefined` otherwise — a board then shows no counters.
   */
  recordedTallyOf: (card?: ViableVerificationSource | null) => ViableWorkTally | undefined
}

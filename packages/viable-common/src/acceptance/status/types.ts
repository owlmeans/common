import type { Gap } from '../../gaps/types.js'
import type { AcceptanceCriterion, CriterionEvidence, CriterionStatus } from '../types.js'

/**
 * The one reading of a criterion's status. Pure and clock-free: steps only append evidence and gaps,
 * and every reader — a gate, the outcome, the ledger, a board tile — gets the same answer.
 */
export interface CriterionStatusHelper {
  /**
   * The status `criterion` stands at, judged by its own evidence plus `evidence` (counted once each)
   * and the gaps naming it (`gap.criterion === criterion.id`, one card's gaps). In order:
   *
   * 1. `waived` when the criterion is — the person's decision sticks until the person lifts it;
   * 2. `blocked` while an open gap names it that is not a failing test (a conflict, a capability, a
   *    missing artifact, a decision, a stall);
   * 3. `failing` while an open failing-test gap names it;
   * 4. the latest evidence of each method (by `at`; on a tie the later in the list): any `fail` makes
   *    it `failing` — `waived` when a waived gap names it;
   * 5. `passing` when the latest evidence of every method in `verify` passes (with no method listed,
   *    when any evidence passes);
   * 6. `waived` when a waived gap names it;
   * 7. `unverified` otherwise — some method has not run, or nothing has.
   */
  compute: (criterion: AcceptanceCriterion, evidence: readonly CriterionEvidence[], gaps: readonly Gap[]) => CriterionStatus
}

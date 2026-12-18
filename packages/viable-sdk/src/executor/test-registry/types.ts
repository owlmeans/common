import type { CheckJobRecord } from '../tests/types.local.js'
import type { TestStackRecord } from '../stack/types.local.js'

/**
 * Where a host's running check jobs and test stacks live between the calls that reach them: the helpers are built per
 * call, while a job or a stack outlives the call that started it. A publisher holds one per context; the local executor
 * shares the process-wide `testRunRegistry`.
 */
export interface TestRunRegistry {
  /** The stack of each tree (at most one), by the tree's absolute root. */
  stacks: Map<string, TestStackRecord>
  /** Every running job of every tree, by `<root>#<jobId>`; a job leaves it once its final answer is written. */
  jobs: Map<string, CheckJobRecord>
}

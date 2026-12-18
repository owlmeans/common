import { TEST_RUN_STATUSES } from '../testing/consts.js'
import type { CriterionResultStatus, RunSliceStatus, TestMethodStatus } from './types.js'

/** The shape version of a stored `test-report` document. */
export const TEST_REPORT_VERSION = 1

/** The shape version of a stored `run-report` document. */
export const RUN_REPORT_VERSION = 1

/** Every {@link TestMethodStatus}, for a schema's `enum`: a method's run ends as a test run does. */
export const TEST_METHOD_STATUSES: readonly TestMethodStatus[] = TEST_RUN_STATUSES

/** Every {@link CriterionResultStatus}, for a schema's `enum`. */
export const CRITERION_RESULT_STATUSES: readonly CriterionResultStatus[] = Object.freeze(['passed', 'failed', 'skipped'])

/** Every {@link RunSliceStatus}, for a schema's `enum`. */
export const RUN_SLICE_STATUSES: readonly RunSliceStatus[] = Object.freeze(['built', 'gaps', 'failed', 'not-built', 'skipped'])

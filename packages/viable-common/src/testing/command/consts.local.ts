import { CheckJobKind, TEST_LEVELS } from '../consts.js'

/** Every job kind a start may name: the test levels, then diagnostics. */
export const CHECK_JOB_KINDS: readonly CheckJobKind[] = Object.freeze([
  ...TEST_LEVELS.map(level => level as string as CheckJobKind), CheckJobKind.Diagnostics,
])

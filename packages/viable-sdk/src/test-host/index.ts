/**
 * The test commands' host-neutral core — the check jobs, the hermetic test stack and their detached records — for a
 * host other than the local executor to run on its own ports (a slot's publisher). Node built-ins and viable-common
 * only: a host may bundle it.
 */
export * from '../executor/tests.js'
export * from '../executor/tests/consts.js'
export * from '../executor/tests/report.js'
export type * from '../executor/tests/types.js'
export * from '../executor/stack.js'
export * from '../executor/stack/consts.js'
export type * from '../executor/stack/types.js'
export * from '../executor/test-registry.js'
export type * from '../executor/test-registry/types.js'
export * from '../executor/detached.js'
export type * from '../executor/detached/types.js'
export { TEST_RUN_KEEP } from '../executor/consts.js'
export type { TestHostPorts, TestModelEndpoint, TestRelayPort, TestRunLog, TestRunTerms } from '../executor/types.js'
export * from '../executor/detached/consts.js'
export * from '../executor/child-env.js'
export type * from '../executor/child-env/types.js'

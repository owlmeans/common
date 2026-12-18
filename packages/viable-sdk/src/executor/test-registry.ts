import type { TestRunRegistry } from './test-registry/types.js'

/** A registry of its own: a publisher's context, a spec. */
export const createTestRunRegistry = (): TestRunRegistry => ({ stacks: new Map(), jobs: new Map() })

/** The local executor's registry, process-wide: the executor is rebuilt per call, its jobs and stack outlive it. */
export const testRunRegistry = createTestRunRegistry()

import type { CriterionStatus, VerifyMethod } from '../acceptance/types.js'
import type { BuiltInventory, RunGateVerdict, Unavailability, UsageSummary } from '../outcome/types.js'
import type { TestRunStatus } from '../testing/types.js'

// Kept as types: closed string unions, written as literals by every producer.
/**
 * How one run of one verification method ended: every case passed, some failed, the run itself
 * broke (`error` — a file that does not load, a stack that does not start), the method could not run
 * (`unavailable` — no browser, no test runtime), or it was stopped.
 */
export type TestMethodStatus = TestRunStatus

/** What the tests tagged with one criterion said in one run. */
export type CriterionResultStatus = 'passed' | 'failed' | 'skipped'

/** How one slice of a build run ended. */
export type RunSliceStatus = 'built' | 'gaps' | 'failed' | 'not-built' | 'skipped'

/** What the tests of one method said about one criterion. */
export interface CriterionResult {
  /** The criterion's id, card-local. */
  criterion: string
  status: CriterionResultStatus
  /** The case ids that carry its tag. */
  tests: string[]
  /** The first failure's message, bounded. */
  message?: string
}

/** The last run of one verification method on a card. */
export interface TestMethodReport {
  method: VerifyMethod
  runId: string
  /** When the run ended (ISO 8601). */
  at: string
  status: TestMethodStatus
  passed: number
  failed: number
  skipped: number
  /** Where the full run report is (`.viable/tests/<runId>.json`, an artifact store key). */
  reportRef?: string
  criteria: CriterionResult[]
}

/** The `test-report` document of a card: the last run of each verification method. Read-only to a person. */
export interface TestReportDocument {
  version: number
  methods: TestMethodReport[]
}

/** One slice of a build run as it ended. */
export interface RunSliceReport {
  /** The slice's key in the run's plan. */
  key: string
  /** The member card it builds, by code. */
  card?: string
  /** The acceptance flow it builds, for a slice of a monolithic spec. */
  flow?: string
  status: RunSliceStatus
  /** Why it is `failed`, `not-built` or `skipped`. */
  reason?: string
  /** The repair rounds it took. */
  rounds?: number
}

/** A criterion whose status the run changed. */
export interface CriterionDelta {
  criterion: string
  /** The card it belongs to, by code — in a container run. */
  card?: string
  from: CriterionStatus
  to: CriterionStatus
}

/** The `run-report` document of a card or a container: what its last build run did. Read-only to a person. */
export interface RunReportDocument {
  version: number
  runId: string
  /** When the run ended (ISO 8601). */
  at: string
  gate: RunGateVerdict
  slices: RunSliceReport[]
  criteria: CriterionDelta[]
  unavailable: Unavailability[]
  built?: BuiltInventory
  removed?: string[]
  usage: UsageSummary
}

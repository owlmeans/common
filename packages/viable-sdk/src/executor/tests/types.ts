import type {
  CheckJobAnswer, CheckJobRef, CheckJobStartArgs, TestLogError, TestReportHelper, TestReportInput,
} from '@owlmeans/viable-common'
import type { LocalPortOptions, LocalTestOptions } from '../types.js'
import type { TestStackHelper } from '../stack/types.js'

/**
 * The check jobs of one directory: a test level run as `bun test`, or the diagnostics script — the
 * local answer to `CheckJobStart`, `CheckJobStatus` and `CheckJobStop`.
 *
 * The executor composes every command itself from the job kind; a target's own `test:*` scripts are
 * never run. Every answer is a `CheckJobAnswer` — a refusal carries a `CheckJobError` prefix in
 * `error` — and nothing here throws for a bad request.
 */
export interface CheckJobHelper {
  /**
   * Start a job and answer at once (`started: true`); the job runs detached in its own process group
   * and is killed at `deadlineAt`. At most one test-level job runs per directory; diagnostics jobs run
   * beside it.
   */
  start: (args: CheckJobStartArgs) => Promise<CheckJobAnswer>
  /** Where a job is: running, or ended with its bounded summary, `reportRef` and log tail. */
  status: (ref: CheckJobRef) => Promise<CheckJobAnswer>
  /** Kill the job's whole process group (found by its argv marker as well) and answer its final state. */
  stop: (ref: CheckJobRef) => Promise<CheckJobAnswer>
}

/** What a check-job helper is bound to beyond its directory. */
export interface CheckJobDeps extends LocalPortOptions {
  /** The stacks a job names by `stackId`: their environment reaches the test process. */
  stack: TestStackHelper
  tests?: LocalTestOptions
  log?: (line: string) => void
}

/** One error block of a `bun test` log: viable-common's `TestLogError`. */
export interface CheckLogError extends TestLogError {}

/** What a finished test-level job is reported from: viable-common's `TestReportInput`. */
export interface CheckReportInput extends TestReportInput {}

/**
 * Reading a finished `bun test` run into a `TestRunReport` — viable-common's `TestReportHelper`, the one
 * rule both executors share (C3, C4), with this machine's paths.
 */
export interface CheckReportHelper extends TestReportHelper {}

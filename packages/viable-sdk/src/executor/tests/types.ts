import type {
  CheckJobAnswer, CheckJobKind, CheckJobRef, CheckJobStartArgs, TestLevel, TestLogError, TestReportHelper, TestReportInput,
} from '@owlmeans/viable-common'
import type { LocalTestHostDeps, TestHostPorts } from '../types.js'
import type { TestStackHelper } from '../stack/types.js'

/**
 * The check jobs of one tree: a test level run as `bun test`, or the diagnostics script — the answer to
 * `CheckJobStart`, `CheckJobStatus` and `CheckJobStop`, on a laptop (`makeCheckJobHelper`) and in a slot (the
 * publisher's ports over `makeCheckJobSupervisor`) alike.
 *
 * The host composes every command itself from the job kind; a target's own `test:*` scripts are never run. Every
 * answer is a `CheckJobAnswer` — a refusal carries a `CheckJobError` prefix in `error` — and nothing here throws for a
 * bad request.
 */
export interface CheckJobHelper {
  /**
   * Start a job and answer at once (`started: true`); the job runs detached in its own process group and is killed at
   * `deadlineAt` (clamped to the host's bound for its kind). At most one test-level job runs per tree; diagnostics jobs
   * run beside it.
   */
  start: (args: CheckJobStartArgs) => Promise<CheckJobAnswer>
  /** Where a job is: running, or ended with its bounded summary, `reportRef` and log tail. */
  status: (ref: CheckJobRef) => Promise<CheckJobAnswer>
  /** Kill the job's whole process group (found by its argv marker as well) and answer its final state. */
  stop: (ref: CheckJobRef) => Promise<CheckJobAnswer>
}

/** The stacks a job names by `stackId`: their environment reaches the test process. */
export interface TestStackEnvSource extends Pick<TestStackHelper, 'envOf'> {}

/** What a level's preload is chosen for. */
export interface CheckJobPreloadRequest {
  level: TestLevel
  /** The job's directory, absolute — where a host may write a preload of its own. */
  dir: string
  /** The environment of the stack the job runs on (`TestStackEnv.env`); absent without one. */
  stack?: Record<string, string>
}

/** What the check jobs need of the host that runs them, beyond the ports every test command takes. */
export interface CheckJobPorts extends TestHostPorts {
  /** The names of the apps the tree serves. */
  apps: () => string[]
  stacks: TestStackEnvSource
  /**
   * What a test-level job takes of the host beyond the allow-list and the test variables: the tree's own database and
   * queue store (none for a unit job), the browsers tree.
   */
  jobEnv: (level: TestLevel) => Promise<Record<string, string>>
  /** The module a level's `bun test` preloads; default `@owlmeans/viable-test-kit/preload/<level>`. */
  preload?: (request: CheckJobPreloadRequest) => Promise<string>
  /**
   * The longest a job of `kind` may run here, whatever deadline it asked for: `items` is the tests its files hold — a
   * type check's, the tree's apps. Default the time of those (`CheckJobBoundHelper.boundOf`), so a large suite is never cut.
   */
  watchdog?: (kind: CheckJobKind, items: number) => number
  /** The file of the personas' sign-in identities, handed to integration and e2e runs that name no stack of their own. */
  identities?: string
  /** The Chromium flags e2e runs receive; default `TEST_CHROMIUM_ARGS`. */
  chromiumArgs?: string
}

/** What the local executor's check jobs are bound to beyond their directory. */
export interface CheckJobDeps extends LocalTestHostDeps {
  /** The stacks a job names by `stackId`: their environment reaches the test process. */
  stack: TestStackEnvSource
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

/** How long a check job may run by what it holds. */
export interface CheckJobBoundHelper {
  /** The tests a job runs: those of its files, else of every test file of its scope. */
  testsOf: (root: string, scope: string, files: readonly string[]) => Promise<number>
  /** The bound of a job over `items` tests (a type check's apps), ms; one at least. */
  boundOf: (items: number) => number
}

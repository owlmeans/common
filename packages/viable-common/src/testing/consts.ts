import type { TestAiMode, TestArtifactKind, TestBounds, TestCaseStatus, TestEnvEntry, TestRunStatus } from './types.js'

/** A test level of a target: its folder under `tests/` and the preload the executor passes for it. */
export enum TestLevel {
  Unit = 'unit',
  Integration = 'integration',
  E2e = 'e2e',
}

/**
 * What a check job runs ({@link SlotShellCommand.CheckJobStart}): one test level, composed into a
 * `bun test` command by the executor itself, or the target's diagnostics script.
 */
export enum CheckJobKind {
  Unit = 'unit',
  Integration = 'integration',
  E2e = 'e2e',
  Diagnostics = 'diagnostics',
}

/**
 * The environment a test process receives — names only, provider-neutral: the executors set them,
 * the target's test kit and `lib/llm.ts` read them.
 */
export enum TestEnv {
  /** The model endpoint a test process talks to: the scripted fake, or the per-run relay (proxied e2e). */
  ModelUrl = 'VIABLE_MODEL_URL',
  /** The per-run token for {@link TestEnv.ModelUrl} — never a provider key. */
  ModelKey = 'VIABLE_MODEL_KEY',
  /** The test stack's apps and their bases, as JSON (`TestStack.apps`). */
  Apps = 'VIABLE_TEST_APPS',
  /** The path of the probe ticket the kit builds its `Authorization: Probe …` header from. */
  ProbeTicket = 'VIABLE_TEST_PROBE_TICKET',
  /** The path of the personas' sign-in identities (IAM mock), for the browser kit. */
  Identities = 'VIABLE_TEST_IDENTITIES',
  /** The scratch database schema of the level (`test_<level>`), truncated and re-seeded by `kit.reset()`. */
  DbSchema = 'VIABLE_TEST_DB_SCHEMA',
  /** Where a failing test leaves its screenshots, console and network logs. */
  Artifacts = 'VIABLE_TEST_ARTIFACTS',
  /** The Chromium flags of the staged browser (`--disable-dev-shm-usage --disable-gpu`). */
  ChromiumArgs = 'VIABLE_CHROMIUM_ARGS',
  /**
   * {@link TEST_STACK_ON} on every process a hermetic test stack starts — each app's api, the worker — and on a job
   * run against one: the marker an application reads to take its test-stack path (a bot connection on the mock
   * transport) where it would otherwise reach an outside service. Absent everywhere else.
   */
  Stack = 'VIABLE_TEST_STACK',
}

/** The value of {@link TestEnv.Stack} on a test stack's processes. */
export const TEST_STACK_ON = '1'

/** Every test level, in the order a card verifies them. */
export const TEST_LEVELS: readonly TestLevel[] = Object.freeze([TestLevel.Unit, TestLevel.Integration, TestLevel.E2e])

/** Every {@link TestEnv} variable and the levels whose processes receive it. */
export const TEST_ENV_TABLE: readonly TestEnvEntry[] = Object.freeze([
  { name: TestEnv.ModelUrl, levels: [TestLevel.Unit, TestLevel.Integration, TestLevel.E2e] },
  { name: TestEnv.ModelKey, levels: [TestLevel.Unit, TestLevel.Integration, TestLevel.E2e] },
  { name: TestEnv.Apps, levels: [TestLevel.Integration, TestLevel.E2e] },
  { name: TestEnv.ProbeTicket, levels: [TestLevel.Integration, TestLevel.E2e] },
  { name: TestEnv.Identities, levels: [TestLevel.E2e] },
  { name: TestEnv.DbSchema, levels: [TestLevel.Integration, TestLevel.E2e] },
  { name: TestEnv.Artifacts, levels: [TestLevel.Unit, TestLevel.Integration, TestLevel.E2e] },
  { name: TestEnv.ChromiumArgs, levels: [TestLevel.E2e] },
  { name: TestEnv.Stack, levels: [TestLevel.Integration, TestLevel.E2e] },
])

/** Every {@link TestCaseStatus}. */
export const TEST_CASE_STATUSES: readonly TestCaseStatus[] =
  Object.freeze(['passed', 'failed', 'skipped', 'todo', 'error', 'timed-out'])

/** The case statuses that fail a run. */
export const TEST_FAILING_STATUSES: readonly TestCaseStatus[] = Object.freeze(['failed', 'error', 'timed-out'])

/** Every {@link TestRunStatus}. */
export const TEST_RUN_STATUSES: readonly TestRunStatus[] = Object.freeze(['passed', 'failed', 'error', 'unavailable', 'stopped'])

/** Every {@link TestArtifactKind}. */
export const TEST_ARTIFACT_KINDS: readonly TestArtifactKind[] = Object.freeze(['screenshot', 'trace', 'console', 'network', 'log'])

/** Every {@link TestAiMode}. */
export const TEST_AI_MODES: readonly TestAiMode[] = Object.freeze(['scripted', 'proxied'])

/**
 * What a test report carries inline: each message at most 4 KB (UTF-8), at most 500 cases. The full
 * report stays a file behind `reportRef`.
 */
export const TEST_REPORT_BOUNDS: TestBounds = Object.freeze({ messageBytes: 4096, cases: 500 })

/** What a cut message ends with. */
export const TEST_TRUNCATION_MARK = '… [truncated]'

/** A criterion's tag in a test's name: `[AC:<card>/<criterion>]`. */
export const CRITERIA_TAG_OPEN = '[AC:'
export const CRITERIA_TAG_CLOSE = ']'
export const CRITERIA_REF_SEPARATOR = '/'

/** A card's code inside a tag (`US-ABCDE`). */
export const CRITERIA_TAG_CARD_PATTERN = '[A-Za-z0-9][A-Za-z0-9_-]*'

/** A criterion's id inside a tag (`C1`, `F2.C3`, `X.C1`, `shop.C2`). */
export const CRITERIA_TAG_CRITERION_PATTERN = '[A-Za-z0-9][A-Za-z0-9_.-]*'

/**
 * The browser commands' limits: at most two sessions at once, closed after five minutes idle or thirty
 * minutes in all; one wait at most thirty seconds.
 */
export const BROWSER_SESSION_LIMITS = Object.freeze({
  sessions: 2,
  idleMs: 5 * 60_000,
  totalMs: 30 * 60_000,
  waitMs: 30_000,
})

/** The artifacts sidecar's file name, inside `VIABLE_TEST_ARTIFACTS` (`TestArtifactsSidecar`). */
export const TEST_ARTIFACTS_SIDECAR = 'artifacts.json'

/** The shape version of the artifacts sidecar (`TestArtifactsSidecar.version`). */
export const TEST_ARTIFACTS_SIDECAR_VERSION = 1

/** The most UTF-8 bytes of a run's log an answer carries (`logTail`). */
export const TEST_LOG_TAIL_BYTES = 4096

/** The names of the cases a run's report adds for what JUnit cannot say (`testReportHelper.compose`). */
export const TEST_REPORT_CASE_NAMES = Object.freeze({
  /** A file that failed to load: bun leaves it out of the JUnit file altogether. */
  load: '(file failed to load)',
  /** An error thrown between the tests of a file that did load. */
  unhandled: '(unhandled error between tests)',
  /** A run that ended in failure with no case to blame — a bad preload, no test file found. */
  run: '(run failed)',
})

/**
 * The probe ticket's file name, in a test stack api's temp directory (`TMPDIR`) — the template's
 * `PROBE_TICKET_FILE`: the executor writes it, the target's probe identity and the test kit read it.
 */
export const TEST_PROBE_TICKET_FILE = 'viable-probe.json'

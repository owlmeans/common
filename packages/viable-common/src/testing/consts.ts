import { TARGET_VERIFY_DIR } from '../integrity/consts.js'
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
  // A level's kind is the level's own word: `kind as string as TestLevel` reads it back.
  Unit = TestLevel.Unit,
  Integration = TestLevel.Integration,
  E2e = TestLevel.E2e,
  Diagnostics = 'diagnostics',
}

/**
 * What a refused or unsuccessful check-job command's `error` starts with: `<code>: <reason>` — the same codes
 * whichever executor (the publisher in a slot, the SDK on a laptop) answers, so a caller tells the cases apart
 * by this prefix alone.
 *
 * Text and not an exception, because "an answer, never a throw" is the executors' contract: a remote caller
 * parses the same answer whether a pod or a laptop produced it — with `checkJobAnswerHelper.parse`, the one reading
 * of the prefix.
 */
export enum CheckJobError {
  /** Not a job this executor runs: an unknown kind, a passed deadline, a path outside the level's folder, a malformed ref. */
  Invalid = 'check-job:invalid',
  /** No job of that id is known in this directory. */
  Unknown = 'check-job:unknown',
  /** Another test-level job is running in this directory — one at a time, because they share the test ports. */
  Busy = 'check-job:busy',
  /** The tree failed the integrity gate, so nothing in it is spawned. */
  Refused = 'check-job:refused',
  /** It cannot run here: no tests at that level, no diagnostics script, no relay for a proxied run, a stack that is not up. */
  Unavailable = 'check-job:unavailable',
  /** It ran and left nothing to report (the diagnostics script wrote no output). */
  Failed = 'check-job:failed',
}

/**
 * How long one test of a level may take when it names no limit of its own. The levels over a running stack wait for its
 * worker and its pages: bun's own 5 s ends such a test before the wait it is in says what it waited for (the kit's job
 * waits end at 30 s, naming the jobs still busy). A unit test keeps bun's.
 */
export const TEST_CASE_TIMEOUT_MS: Readonly<Partial<Record<TestLevel, number>>> = Object.freeze({
  [TestLevel.Integration]: 60_000, [TestLevel.E2e]: 60_000,
})

/**
 * The argv marker of a check job's process: `--viable-check=<jobId>`. `bun test` and `bun run` both ignore a flag
 * they do not know (placed before the script name for `bun run`), so the marker never reaches the target's code; a
 * stop finds the job's processes by it after a restart.
 */
export const CHECK_JOB_MARKER = '--viable-check='

/** Where a test-level job keeps its files: `.viable/tests/<jobId>/`. */
export const CHECK_JOB_DIR = `${TARGET_VERIFY_DIR}/tests`

/** Where a diagnostics job writes: `.viable/diag/<jobId>.json` (output), `.log`, `.job.json`. */
export const DIAG_JOB_DIR = `${TARGET_VERIFY_DIR}/diag`

/** What a refused or failed test-stack command's `error` starts with: `<code>: <reason>`, as {@link CheckJobError}. */
export enum TestStackError {
  /** Not a stack this executor brings up: an unknown AI mode, an app the tree does not serve, a unit level, a malformed ref. */
  Invalid = 'test-stack:invalid',
  /** No stack of that id is known in this directory (or the process that held it is gone). */
  Unknown = 'test-stack:unknown',
  /** A stack is already up in this directory — one at a time, because they share the test ports. */
  Busy = 'test-stack:busy',
  /** The tree failed the integrity gate, so nothing in it is spawned. */
  Refused = 'test-stack:refused',
  /** It cannot come up here: a proxied stack with no relay offered by the host. */
  Unavailable = 'test-stack:unavailable',
  /** It tried and did not come up: the build, a port, a process that exited, a health answer, the ready window. */
  Failed = 'test-stack:failed',
}

/**
 * The argv marker of a stack's processes: `--viable-test=<stackId>:<part>`, `<part>` an app's name or `worker`. A
 * port is reclaimed only from a process carrying both `dist/index.js` and this prefix.
 */
export const TEST_STACK_MARKER = '--viable-test='

/** Where a stack keeps its files: `.viable/stacks/<stackId>/`. */
export const TEST_STACK_DIR = `${TARGET_VERIFY_DIR}/stacks`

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
  /**
   * The path of the personas' sign-in identities (the test stack's IAM mock): the browser kit's sign-in at e2e, and
   * `kit.api.signedIn` at integration and e2e. Absent where no mock signs anybody in (a production-mode slot, a local run).
   */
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
  { name: TestEnv.Identities, levels: [TestLevel.Integration, TestLevel.E2e] },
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
export const TEST_ARTIFACT_KINDS: readonly TestArtifactKind[] = Object.freeze(['screenshot', 'trace', 'console', 'network', 'log', 'aria'])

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

/**
 * The cookie that signs a browser in at the test IAM without its persona picker: its value names a
 * persona (id or e-mail). Set on the IAM's host — cookies ignore ports, so one cookie serves every
 * port. The test IAM reads it; a `TestIdentity`'s `cookie` carries it to the test kit.
 */
export const TEST_IAM_PERSONA_COOKIE = 'test-iam-persona'

/**
 * The persona that owns the project's organization and holds the owner's marker (`ADMIN_PERMISSION`):
 * the test kit derives it, the test IAM makes it its organization's owner.
 */
export const TEST_OWNER_PERSONA = 'owner'

/**
 * A generated app's dispatcher: its sign-in screen, and where the IAM returns a sign-in (the OIDC
 * callback). The test IAM registers it as a redirect URI; the test kit recognises it in the browser.
 */
export const TEST_DISPATCHER_PATH = '/dispatcher'

/** The dispatcher's login methods: one control per way to sign in, the first the IAM's. */
export const TEST_LOGIN_METHOD_SELECTOR = '[data-login-method]'

/** The dispatcher's terms agreement: ticked before a login method is pressed. */
export const TEST_LOGIN_TERMS_SELECTOR = '[data-login-terms]'

/** A page part that waits for a signed-in person: gone once the sign-in has landed. */
export const TEST_REQUIRE_AUTH_SELECTOR = '[data-require-auth]'

/** The post-sign-in marketing-consent step, shown only while something is pending. */
export const TEST_MARKETING_CONSENT_SELECTOR = '[data-marketing-consent]'

/** The artifacts sidecar's file name, inside `VIABLE_TEST_ARTIFACTS` (`TestArtifactsSidecar`). */
export const TEST_ARTIFACTS_SIDECAR = 'artifacts.json'

/** The files of one test-level job, inside its directory ({@link CHECK_JOB_DIR}); an executor may add its own. */
export const CHECK_JOB_FILES = Object.freeze({
  junit: 'junit.xml',
  log: 'output.log',
  report: 'report.json',
  state: 'job.json',
  artifacts: 'artifacts',
  /** The sidecar the kit writes into the artifacts directory when a case leaves evidence behind. */
  sidecar: TEST_ARTIFACTS_SIDECAR,
})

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

/** The personas' sign-in identities of a stack, in the same directory: what {@link TestEnv.Identities} names for a job on it. */
export const TEST_IDENTITIES_FILE = 'identities.json'

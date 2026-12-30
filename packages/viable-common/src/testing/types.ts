import type { CheckJobKind, TestEnv, TestLevel } from './consts.js'

// Kept as types: closed string unions, written as literals by both executors.
/** How one test case ended. `timed-out` is a failure the runner's timeout caused. */
export type TestCaseStatus = 'passed' | 'failed' | 'skipped' | 'todo' | 'error' | 'timed-out'

/**
 * How one run ended: every case passed, some failed, the run broke before any case could report or
 * around cases that all passed (`error` — a file that does not load, a failing setup; see `setupError`),
 * the level could not run here
 * (`unavailable`), or it was stopped.
 */
export type TestRunStatus = 'passed' | 'failed' | 'error' | 'unavailable' | 'stopped'

/** What a failing case left behind; `aria` is the page's accessibility tree (YAML) at the failure. */
export type TestArtifactKind = 'screenshot' | 'trace' | 'console' | 'network' | 'log' | 'aria'

/** What answers the model in a test stack: the scripted fake, or the per-run relay (dev preview only). */
export type TestAiMode = 'scripted' | 'proxied'

/** One artifact of a case, by project-relative path. */
export interface TestArtifact {
  kind: TestArtifactKind
  path: string
}

/** One test case as a run reported it. */
export interface TestCaseResult {
  /** `<file> > <suite…> > <name>`, `#<n>` appended to a repeated one — stable across runs of the same tree. */
  id: string
  file: string
  /** The enclosing `describe` names, outermost first. */
  suite: string[]
  name: string
  line?: number
  /** The `<card>/<criterion>` refs tagged in its name or its suites' names. */
  criteria: string[]
  status: TestCaseStatus
  message?: string
  expected?: string
  received?: string
  /** The failing location, `file:line:column`. */
  frame?: string
  durationMs: number
  /** It passed only on a retry. */
  flaky?: boolean
  artifacts: TestArtifact[]
}

/** What bounding cut from a report. */
export interface TestRunTruncation {
  /** The cases dropped past the case bound. */
  cases: number
  /** The message fields cut to the byte bound. */
  messages: number
}

/** The full report of one run of one level — the file behind `reportRef`. */
export interface TestRunReport {
  runId: string
  level: TestLevel
  status: TestRunStatus
  cases: TestCaseResult[]
  /** Why the run broke before its cases reported (`status: 'error'`): a file that does not load. */
  setupError?: string
  /** Where the run's full log is. */
  logPath?: string
  /** The app it ran for, in a project split into apps. */
  app?: string
  /** Present when bounding cut something. */
  truncated?: TestRunTruncation
}

/** One failing case as the engine sees it. */
export interface TestFailureSummary {
  id: string
  name: string
  file: string
  message: string
  /** Expected, received and the failing frame, bounded. */
  excerpt: string
  criteria: string[]
}

/** What a run answers the engine with; the full report is behind `reportRef`. */
export interface TestRunSummary {
  runId: string
  level: TestLevel
  status: TestRunStatus
  passed: number
  /** The failing cases, failed, errored and timed out, in run order — at most the report's case bound. */
  failed: TestFailureSummary[]
  /** Every failing case, past the bound included. */
  failedTotal: number
  /** Skipped and todo cases. */
  skipped: number
  ms: number
  reportRef: string
}

/** The report bounds. */
export interface TestBounds {
  /** The most UTF-8 bytes one message field keeps. */
  messageBytes: number
  /** The most cases one report keeps. */
  cases: number
}

/** One environment variable of a test process and the levels that receive it. */
export interface TestEnvEntry {
  name: TestEnv
  levels: TestLevel[]
}

/**
 * {@link SlotShellCommand.CheckJobStart}'s body. The executor composes the command: `bun test
 * --reporter=junit … tests/<level>[/<app>]` for a level, `bun run viable:diag` for diagnostics.
 */
export interface CheckJobStartArgs {
  kind: CheckJobKind
  /** The app it runs for, in a project split into apps. */
  app?: string
  /** Test files, project-relative. */
  files?: string[]
  /** Test-name patterns. */
  names?: string[]
  /** `<card>/<criterion>` refs — selected by their tags. */
  criteria?: string[]
  /** The test stack an integration or e2e job runs against. */
  stackId?: string
  ai?: TestAiMode
  /** A run on the tree before the change, to tell a new failure from an old one. */
  baseline?: boolean
  /** When the job must have ended (epoch milliseconds); the executor kills it then. */
  deadlineAt: number
  /** Diagnostics: the request file, project-relative (`.viable/diag/<id>.request.json`). */
  request?: string
}

/** A check job, by id. */
export interface CheckJobRef {
  jobId: string
}

/** What every check-job command answers. */
export interface CheckJobAnswer {
  jobId: string
  /** `CheckJobStart`: the job was spawned. */
  started?: boolean
  running: boolean
  done?: boolean
  exitCode?: number
  timedOut?: boolean
  /** A test level's summary, once it ended. */
  summary?: TestRunSummary
  /** Where the full report (a level) or the output (diagnostics) is. */
  reportRef?: string
  /** The log's tail, bounded. */
  logTail?: string
  error?: string
}

/** One app of a test stack. */
export interface TestStackApp {
  name: string
  webUrl: string
  apiUrl: string
}

/** A running hermetic test stack. */
export interface TestStack {
  stackId: string
  ai: TestAiMode
  apps: TestStackApp[]
}

/** {@link SlotShellCommand.TestStackUp}'s body. */
export interface TestStackUpArgs {
  ai: TestAiMode
  /** The apps to start; every app when absent. */
  apps?: string[]
  /**
   * The app a run is about: it comes up with the others (`apps`, every app when absent; added to `apps` when they do
   * not name it) and is listed FIRST in the stack — the app a test that names none reaches. A flow that crosses apps
   * (a patient's booking the clinic reads) is tested from either side.
   */
  app?: string
  /**
   * `false` for a stack no browser opens (a server-side test call): its browser bundles are not built, and its web
   * port answers every api by its mount and serves no page. Absent, they are built — a host that does not know the
   * flag builds them too, so a stack a browser does open never depends on it.
   */
  web?: boolean
}

/** A test stack, by id. */
export interface TestStackRef {
  stackId: string
}

/** What every test-stack command answers. */
export interface TestStackAnswer {
  stackId: string
  /** `TestStackUp`: the stack is starting. */
  started?: boolean
  /** Every app answers on its test ports. */
  ready: boolean
  /** The stack, once ready. */
  stack?: TestStack
  error?: string
  /**
   * What the stack's own servers reported going wrong, the newest last, bounded. The log goes with the stack: whoever has
   * to repair what a check saw asks for it while the stack is up. Absent — nothing was reported, or an older runtime.
   */
  trouble?: TestStackTrouble[]
}

/** One thing a server of a test stack reported going wrong: an error line of its log, or a model call nothing answered. */
export interface TestStackTrouble {
  /** The process that said it (`main:api`, `worker`, `model`). */
  part: string
  /** The line, bounded, with every secret value of the stack's environment removed. */
  text: string
  /** ISO 8601, where the line says when. */
  at?: string
}

/** A browser session's fixed viewport. */
export interface BrowserViewport {
  width: number
  height: number
}

/** {@link SlotShellCommand.BrowserOpen}'s body. */
export interface BrowserOpenArgs {
  stackId: string
  app?: string
  /** The persona it starts signed in as. */
  persona?: string
  viewport?: BrowserViewport
}

/** A browser session, by id. */
export interface BrowserSessionRef {
  session: string
}

/**
 * {@link SlotShellCommand.BrowserAct}'s body: one action of the session's action set (navigate,
 * snapshot, click, type, …) and its arguments, as the browser session module defines them.
 */
export interface BrowserActArgs {
  session: string
  action: string
  args?: Record<string, unknown>
}

/** What every browser command answers. `result` is the action's own answer. */
export interface BrowserAnswer {
  session: string
  ok: boolean
  result?: unknown
  error?: string
}

/** A cookie that makes the test IAM approve a persona at once. */
export interface TestIdentityCookie {
  name: string
  value: string
  /** Where it is set; the issuer when absent (or `domain` + `path`). */
  url?: string
  domain?: string
  path?: string
}

/**
 * How a persona signs in through the test IAM — one entry of the `VIABLE_TEST_IDENTITIES` file (a JSON
 * list, or `{ identities: [...] }`), as the executors write it and the target's test kit reads it.
 */
export interface TestIdentity {
  persona: string
  /** The accessible name of the persona's button in the IAM picker; the persona key when absent. */
  label?: string
  /** The IAM issuer. */
  issuer?: string
  /** Sent as `login_hint` on the authorization request, for auto-approval. */
  loginHint?: string
  /** Set before sign-in, for auto-approval. */
  cookie?: TestIdentityCookie
  /** The app it signs in to. */
  app?: string
  /** The persona's sign-in e-mail — what a test types where a criterion names that person's e-mail. */
  email?: string
  /**
   * The persona's name as the IAM reports it (its profile name, else its label) — what a screen that shows who did
   * something (a borrower, an assignee, an author) shows for that person.
   */
  name?: string
}

/** One artifact of a failed case in the sidecar — what the executor joins to the case by name. */
export interface TestArtifactsEntry {
  /** The test's name. */
  name: string
  /** The test file, relative to the cwd, when known. */
  file?: string
  kind: TestArtifactKind
  path: string
}

/**
 * The artifacts sidecar ({@link TEST_ARTIFACTS_SIDECAR}) in `VIABLE_TEST_ARTIFACTS`: every artifact of every
 * failed case, written by the target's test kit and read by the executor's report.
 */
export interface TestArtifactsSidecar {
  /** {@link TEST_ARTIFACTS_SIDECAR_VERSION}. */
  version: number
  artifacts: TestArtifactsEntry[]
}

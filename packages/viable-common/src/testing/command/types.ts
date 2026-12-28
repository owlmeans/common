import type { CheckJobError, CheckJobKind, TestLevel } from '../consts.js'
import type { TestAiMode } from '../types.js'

/** One `bun test` run as an executor composes it — never read from the target's scripts. */
export interface TestCommandInput {
  /** The JUnit file bun writes, project-relative. */
  junit: string
  /** The module the level's process preloads. */
  preload: string
  /** The `-t` test-name pattern (`namePattern`); absent or `null` runs every test of the paths. */
  pattern?: string | null
  /** How long one test may take ({@link TEST_CASE_TIMEOUT_MS} of the level); bun's own 5 s when absent. */
  timeoutMs?: number
  /** A flag bun ignores that names the run's processes (the executor's argv marker), before the paths. */
  marker?: string
  /** Project-relative files inside {@link scope}; the scope itself runs when this is empty. */
  files: readonly string[]
  /** The level's folder (`TestCommandHelper.scope`). */
  scope: string
}

/** What the executor needs to read a check-job start against its own tree. */
export interface CheckJobStartContext {
  /** The apps the tree serves (`main` alone for a one-app project). */
  apps: readonly string[]
  /** A fresh job id for a known kind: `<kind>-<12 hex>` (the executor's own randomness). */
  idOf: (kind: CheckJobKind) => string
  /** Now, in epoch milliseconds; default `Date.now()`. */
  now?: number
}

/** A start every executor refuses before it looks at its tree: the job id (`''` before the kind is known) and why. */
export interface CheckJobStartRefusal {
  jobId: string
  error: CheckJobError
  reason: string
}

/** A start that passed: what the executor runs, before its own checks (busy, the level's folder, stack, model, integrity). */
export interface CheckJobStartPlan {
  jobId: string
  kind: CheckJobKind
  deadlineAt: number
  ai?: TestAiMode
  /** Diagnostics: the request file, normalized and inside the project (its existence is the executor's to check). */
  request?: string
  /** A test level's level, scope, files and `-t` pattern; absent for diagnostics. */
  level?: TestLevel
  app?: string
  scope?: string
  files: string[]
  pattern: string | null
  stackId?: string
}

/**
 * The test command every executor composes (C3, C4): the level's folder, the paths a caller may name in
 * it, the one name pattern of its test names and criteria, and `bun test`'s arguments — so the same run
 * selects the same tests whichever host composes it. Pure.
 */
export interface TestCommandHelper {
  /** `tests/<level>`, or `tests/<level>/<app>` for one app of a project split into apps. */
  scope: (level: TestLevel, app?: string) => string
  /**
   * A project-relative path, normalized (`\` read as `/`, `.` and `..` resolved, no leading `./`);
   * `null` when it is empty, absolute, or leaves the project.
   */
  relativeIn: (file: string) => string | null
  /** Whether a normalized path is the scope or lies inside it. */
  inScope: (file: string, scope: string) => boolean
  /**
   * The one `-t` pattern: each test-name pattern and the criteria refs' tag pattern
   * (`criteriaTagHelper.namePattern`), each in a group, joined by `|`; `null` when there is neither.
   * Throws a `TypeError` for a malformed criteria ref.
   */
  namePattern: (names: readonly string[], criteria: readonly string[]) => string | null
  /**
   * `bun test`'s arguments, without `bun`: the JUnit reporter and its file, the preload, the pattern,
   * the marker, and every path `./`-prefixed — a bare `tests/unit` is a substring FILTER to bun and
   * would also run any `<somewhere>/tests/unit/**` of the tree.
   */
  argv: (input: TestCommandInput) => string[]
  /**
   * A check-job start's arguments read as every executor reads them, before it looks at its tree — a refusal
   * (`CheckJobError.Invalid`), or the plan: the kind is a known one, `deadlineAt` a finite time still ahead, `ai`
   * a known mode; for diagnostics the request file inside the project; for a level a proxied model only at e2e,
   * an app the tree serves, every file inside the level's scope, non-empty name patterns, well-formed criteria
   * refs whose combined pattern compiles, and no stack for a unit job. Never throws.
   */
  checkStart: (args: unknown, context: CheckJobStartContext) => CheckJobStartRefusal | CheckJobStartPlan
}

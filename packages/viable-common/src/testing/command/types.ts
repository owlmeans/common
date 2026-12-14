import type { TestLevel } from '../consts.js'

/** One `bun test` run as an executor composes it — never read from the target's scripts. */
export interface TestCommandInput {
  /** The JUnit file bun writes, project-relative. */
  junit: string
  /** The module the level's process preloads. */
  preload: string
  /** The `-t` test-name pattern (`namePattern`); absent or `null` runs every test of the paths. */
  pattern?: string | null
  /** A flag bun ignores that names the run's processes (the executor's argv marker), before the paths. */
  marker?: string
  /** Project-relative files inside {@link scope}; the scope itself runs when this is empty. */
  files: readonly string[]
  /** The level's folder (`TestCommandHelper.scope`). */
  scope: string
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
}

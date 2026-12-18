import type { TestLevel } from '../consts.js'
import type { TestCaseResult, TestRunReport } from '../types.js'

/** One error block of a `bun test` log: the file it was printed under and its text. */
export interface TestLogError {
  /** Project-relative, as bun prints it; `''` when no file header preceded it. */
  file: string
  message: string
}

/** What a finished test-level run is reported from — the same in every executor. */
export interface TestReportInput {
  runId: string
  level: TestLevel
  app?: string
  /** The JUnit file's text; `null` when bun wrote none (its only file failed to load, a bad preload). */
  junit: string | null
  /** The run's combined output (its tail). */
  log: string
  /** `null` when the process was killed by a signal or its code is unknown. */
  exitCode: number | null
  stopped: boolean
  timedOut: boolean
  /** The artifacts sidecar (`TestArtifactsSidecar`), parsed; anything else is ignored. */
  sidecar?: unknown
  /** The project root — artifact paths are reported relative to it. */
  root: string
  /** The log, project-relative. */
  logPath: string
}

/** A path relative to `root`, or `null` when `file` (absolute, or relative to `root`) lies outside it. */
export interface TestReportRelativePath {
  (root: string, file: string): string | null
}

export interface TestReportOptions {
  /** How an artifact's path is made project-relative; default POSIX paths, resolved without the file system. */
  relativeTo?: TestReportRelativePath
}

/**
 * Reading a finished `bun test` run into a `TestRunReport` — one rule for every executor (C3, C4), so a
 * run reads the same whichever host ran it.
 *
 * Pure. Bun's JUnit output omits a file that fails to load — and writes no file at all when that was
 * its only one — so the report reads the exit code and the log as well: every "Unhandled error between
 * tests" block becomes an `error` case (`TEST_REPORT_CASE_NAMES`), and a file missing from the JUnit
 * file sets `setupError`.
 */
export interface TestReportHelper {
  /** Every "Unhandled error between tests" block of a log, in order. */
  logErrors: (log: string) => TestLogError[]
  /** The last `bytes` UTF-8 bytes of a text (default `TEST_LOG_TAIL_BYTES`), never starting inside a character. */
  tail: (text: string, bytes?: number) => string
  /** Attach the sidecar's artifacts to the cases they name (by case id, or by name and file). */
  attachArtifacts: (cases: TestCaseResult[], sidecar: unknown, root: string) => TestCaseResult[]
  /**
   * The full report of a finished run. Status: `stopped` when stopped; `error` when it passed its
   * deadline, a file failed to load, it failed with no case at all, or it exited failing while no case
   * failed (`setupError` says so, a synthetic `run` case names it — a setup or environment problem, never
   * a case to repair); `failed` when a case failed (the synthetic error-between-tests cases included);
   * `error` for any other failing exit; else `passed`.
   */
  compose: (input: TestReportInput) => TestRunReport
}

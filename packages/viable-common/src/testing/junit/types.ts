import type { TestCaseResult } from '../types.js'

/** The counts of a parsed run, over its cases. */
export interface JunitTotals {
  tests: number
  passed: number
  /** Failed and timed-out cases. */
  failures: number
  errors: number
  /** Skipped and todo cases. */
  skipped: number
}

/** What a JUnit file says. */
export interface JunitParseResult {
  cases: TestCaseResult[]
  totals: JunitTotals
  /**
   * Why the text is not a whole JUnit document — no root element, an unclosed or mismatched tag. The
   * cases read before the fault are kept. Absent when it parsed whole.
   */
  malformed?: string
}

/**
 * The reader of `bun test --reporter=junit` output.
 *
 * Bun nests a `<testsuite>` per file and one per `describe` inside it; a case's suite path is read from
 * that nesting (its `classname` is reversed). A file that fails to load is absent from the XML, and a run
 * whose only file fails to load writes none — the caller reads the exit code for that (`setupError`).
 */
export interface JunitHelper {
  /** Every case of `xml`, in document order. Never throws: a fault is reported as `malformed`. */
  parse: (xml: string) => JunitParseResult
}

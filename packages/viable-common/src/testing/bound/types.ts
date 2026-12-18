import type { TestBounds, TestCaseResult, TestRunReport, TestRunSummary } from '../types.js'

/**
 * What a test report carries inline: messages at most 4 KB, at most 500 cases (`TEST_REPORT_BOUNDS`).
 * The full report stays a file; these are the copies a document, a summary or a model reads.
 */
export interface ReportBoundHelper {
  /** `text` cut to `maxBytes` UTF-8 bytes (default 4 KB), the truncation mark included; unchanged when it fits. */
  message: (text: string, maxBytes?: number) => string
  /** Whether a case fails its run (`TEST_FAILING_STATUSES`: failed, error, timed out). */
  isFailing: (item: TestCaseResult) => boolean
  /**
   * `report` within `bounds` (default `TEST_REPORT_BOUNDS`): every message, expected, received and frame
   * cut to the byte bound; at most the case bound kept — the failing cases first, each group in run
   * order — and `truncated` counting what was cut. The same object's copy, untouched, when nothing was.
   */
  report: (report: TestRunReport, bounds?: Partial<TestBounds>) => TestRunReport
  /**
   * The summary of `report` for the engine: counts over every case, the failing cases (at most the
   * case bound, messages bounded) and `failedTotal` over all of them.
   */
  summary: (report: TestRunReport, reportRef: string, bounds?: Partial<TestBounds>) => TestRunSummary
}

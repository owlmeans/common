import { TEST_FAILING_STATUSES, TEST_REPORT_BOUNDS, TEST_TRUNCATION_MARK } from './consts.js'
import type { ReportBoundHelper } from './bound/types.js'
import type { TestBounds, TestCaseResult } from './types.js'

export const createReportBoundHelper = (): ReportBoundHelper => {
  const bytesOf = (codePoint: number): number => codePoint < 0x80 ? 1 : codePoint < 0x800 ? 2 : codePoint < 0x10000 ? 3 : 4

  const sizeOf = (text: string): number => {
    let size = 0
    for (const char of text) size += bytesOf(char.codePointAt(0) ?? 0)

    return size
  }

  const boundsOf = (bounds?: Partial<TestBounds>): TestBounds => ({ ...TEST_REPORT_BOUNDS, ...bounds })

  const message: ReportBoundHelper['message'] = (text, maxBytes = TEST_REPORT_BOUNDS.messageBytes) => {
    if (sizeOf(text) <= maxBytes) return text
    const room = maxBytes - sizeOf(TEST_TRUNCATION_MARK)
    if (room <= 0) return ''
    let kept = ''
    let size = 0
    for (const char of text) {
      const next = bytesOf(char.codePointAt(0) ?? 0)
      if (size + next > room) break
      kept += char
      size += next
    }

    return kept + TEST_TRUNCATION_MARK
  }

  const isFailing = (item: TestCaseResult): boolean => TEST_FAILING_STATUSES.includes(item.status)

  const boundedFields = ['message', 'expected', 'received', 'frame'] as const

  const report: ReportBoundHelper['report'] = (input, bounds) => {
    const { messageBytes, cases: maxCases } = boundsOf(bounds)
    let messages = 0
    const bounded = input.cases.map(item => {
      let copy: TestCaseResult | null = null
      for (const field of boundedFields) {
        const value = item[field]
        if (value == null) continue
        const cut = message(value, messageBytes)
        if (cut === value) continue
        copy ??= { ...item }
        copy[field] = cut
        messages++
      }

      return copy ?? item
    })

    let kept = bounded
    if (bounded.length > maxCases) {
      const failing = bounded.filter(isFailing)
      const keep = new Set([...failing, ...bounded.filter(item => !isFailing(item))].slice(0, maxCases))
      kept = bounded.filter(item => keep.has(item))
    }
    const cases = bounded.length - kept.length
    if (cases === 0 && messages === 0) return { ...input }

    return {
      ...input,
      cases: kept,
      truncated: {
        cases: cases + (input.truncated?.cases ?? 0),
        messages: messages + (input.truncated?.messages ?? 0),
      },
    }
  }

  const excerptOf = (item: TestCaseResult, messageBytes: number): string => message([
    item.expected != null ? `Expected: ${item.expected}` : null,
    item.received != null ? `Received: ${item.received}` : null,
    item.frame != null ? `at ${item.frame}` : null,
  ].filter((line): line is string => line != null).join('\n'), messageBytes)

  const summary: ReportBoundHelper['summary'] = (input, reportRef, bounds) => {
    const { messageBytes, cases: maxCases } = boundsOf(bounds)
    const failing = input.cases.filter(isFailing)

    return {
      runId: input.runId,
      level: input.level,
      status: input.status,
      passed: input.cases.filter(item => item.status === 'passed').length,
      failed: failing.slice(0, maxCases).map(item => ({
        id: item.id,
        name: item.name,
        file: item.file,
        message: message(item.message ?? input.setupError ?? '', messageBytes),
        excerpt: excerptOf(item, messageBytes),
        criteria: [...item.criteria],
      })),
      failedTotal: failing.length,
      skipped: input.cases.filter(item => item.status === 'skipped' || item.status === 'todo').length,
      ms: input.cases.reduce((total, item) => total + item.durationMs, 0),
      reportRef,
    }
  }

  return { message, report, summary }
}

export const reportBoundHelper = createReportBoundHelper()

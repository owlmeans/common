import { describe, expect, test } from 'bun:test'
import { reportBoundHelper } from '../src/testing/bound.js'
import { TEST_REPORT_BOUNDS, TEST_TRUNCATION_MARK, TestLevel } from '../src/testing/consts.js'
import type { TestCaseResult, TestRunReport } from '../src/testing/types.js'
import * as barrel from '../src/index.js'

const utf8 = (text: string): number => new TextEncoder().encode(text).length

const testCase = (index: number, patch: Partial<TestCaseResult> = {}): TestCaseResult => ({
  id: `tests/unit/a.test.ts > case ${index}`, file: 'tests/unit/a.test.ts', suite: [], name: `case ${index}`, criteria: [],
  status: 'passed', durationMs: 1, artifacts: [], ...patch,
})

const run = (cases: TestCaseResult[]): TestRunReport => ({ runId: 'r1', level: TestLevel.Unit, status: 'failed', cases })

describe('viable-common - report bounds', () => {
  test('the bounds: 4 KB per message, 500 cases', () => {
    expect(TEST_REPORT_BOUNDS).toEqual({ messageBytes: 4096, cases: 500 })
  })

  test('a message is cut to the byte bound, the mark included, never inside a character', () => {
    expect(reportBoundHelper.message('short')).toBe('short')
    const ascii = reportBoundHelper.message('a'.repeat(5000))
    expect(utf8(ascii)).toBeLessThanOrEqual(4096)
    expect(ascii.endsWith(TEST_TRUNCATION_MARK)).toBe(true)
    for (const char of ['é', '中', '😀']) {
      const cut = reportBoundHelper.message(char.repeat(3000), 100)
      expect(utf8(cut)).toBeLessThanOrEqual(100)
      expect(cut.endsWith(TEST_TRUNCATION_MARK)).toBe(true)
      expect(cut.slice(0, -TEST_TRUNCATION_MARK.length).replaceAll(char, '')).toBe('')
    }
    expect(reportBoundHelper.message('x'.repeat(4096))).toBe('x'.repeat(4096))
    expect(reportBoundHelper.message('long text', 3)).toBe('')
  })

  test('a report within bounds comes back equal and unmarked', () => {
    const input = run([testCase(1), testCase(2, { status: 'failed', message: 'boom' })])
    const output = reportBoundHelper.report(input)
    expect(output).toEqual(input)
    expect(output).not.toBe(input)
    expect(output.truncated).toBeUndefined()
  })

  test('every message field is cut and counted', () => {
    const long = 'z'.repeat(5000)
    const output = reportBoundHelper.report(run([testCase(1, { status: 'failed', message: long, expected: long, received: 'ok', frame: long })]))
    const only = output.cases[0]
    expect([only.message, only.expected, only.frame].every(value => utf8(value!) <= 4096)).toBe(true)
    expect(only.received).toBe('ok')
    expect(output.truncated).toEqual({ cases: 0, messages: 3 })
  })

  test('past the case bound the failing cases stay first choice, each group in run order', () => {
    const cases = Array.from({ length: 520 }, (_, index) => testCase(index, {
      status: index % 100 === 99 ? 'failed' : index === 7 ? 'timed-out' : index === 8 ? 'error' : 'passed',
    }))
    const output = reportBoundHelper.report(run(cases))
    expect(output.cases).toHaveLength(500)
    expect(output.truncated).toEqual({ cases: 20, messages: 0 })
    const failing = output.cases.filter(item => item.status !== 'passed').map(item => item.name)
    expect(failing).toEqual(['case 7', 'case 8', 'case 99', 'case 199', 'case 299', 'case 399', 'case 499'])
    const indexes = output.cases.map(item => Number(item.name.slice(5)))
    expect([...indexes].sort((a, b) => a - b)).toEqual(indexes)
    expect(reportBoundHelper.report(run(cases), { cases: 5 }).cases.map(item => item.name))
      .toEqual(['case 7', 'case 8', 'case 99', 'case 199', 'case 299'])
  })

  test('the summary counts every case and lists the failing ones, bounded', () => {
    const report = run([
      testCase(1, { durationMs: 10 }),
      testCase(2, { status: 'failed', message: 'm'.repeat(5000), expected: '1', received: '2', frame: 'a.test.ts:3:4', criteria: ['US-A/C1'], durationMs: 5 }),
      testCase(3, { status: 'skipped' }),
      testCase(4, { status: 'todo' }),
      testCase(5, { status: 'timed-out' }),
    ])
    const summary = reportBoundHelper.summary(report, '.viable/tests/r1/report.json')
    expect(summary).toMatchObject({ runId: 'r1', level: 'unit', status: 'failed', passed: 1, failedTotal: 2, skipped: 2, ms: 18,
      reportRef: '.viable/tests/r1/report.json' })
    expect(summary.failed.map(item => item.name)).toEqual(['case 2', 'case 5'])
    expect(utf8(summary.failed[0].message)).toBeLessThanOrEqual(4096)
    expect(summary.failed[0].excerpt).toBe('Expected: 1\nReceived: 2\nat a.test.ts:3:4')
    expect(summary.failed[0].criteria).toEqual(['US-A/C1'])
    expect(summary.failed[1].message).toBe('')
    expect(reportBoundHelper.summary(report, 'r', { cases: 1 })).toMatchObject({ failedTotal: 2, failed: [{ name: 'case 2' }] })
  })

  test('exported through the barrel', () => {
    expect(barrel.reportBoundHelper).toBe(reportBoundHelper)
  })
})

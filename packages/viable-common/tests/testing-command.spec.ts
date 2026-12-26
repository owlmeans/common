import { describe, expect, test } from 'bun:test'
import { CheckJobError, CheckJobKind, TEST_CASE_TIMEOUT_MS, TestLevel } from '../src/testing/consts.js'
import { testCommandHelper } from '../src/testing/command.js'
import * as barrel from '../src/index.js'

/** The test command both executors compose (C3, C4): scope, paths, the name pattern and `bun test`'s arguments. */
describe('viable-common - test command', () => {
  test('the barrel exports the helper', () => {
    expect(barrel.testCommandHelper).toBe(testCommandHelper)
  })

  test('a level\'s folder, per app in a project split into apps', () => {
    expect(testCommandHelper.scope(TestLevel.Unit)).toBe('tests/unit')
    expect(testCommandHelper.scope(TestLevel.E2e, 'admin')).toBe('tests/e2e/admin')
  })

  test('paths are normalized project-relative; absolute or escaping ones are refused', () => {
    expect(testCommandHelper.relativeIn('./tests/unit/a.test.ts')).toBe('tests/unit/a.test.ts')
    expect(testCommandHelper.relativeIn('tests\\unit\\x\\..\\a.test.ts')).toBe('tests/unit/a.test.ts')
    expect(testCommandHelper.relativeIn('tests//unit/')).toBe('tests/unit')
    for (const bad of ['', '  ', '/etc/passwd', '\\abs', '../x', 'tests/../../x', '..']) expect(testCommandHelper.relativeIn(bad)).toBeNull()
    expect(testCommandHelper.inScope('tests/unit', 'tests/unit')).toBe(true)
    expect(testCommandHelper.inScope('tests/unit/a.test.ts', 'tests/unit')).toBe(true)
    expect(testCommandHelper.inScope('tests/unitx/a.test.ts', 'tests/unit')).toBe(false)
  })

  test('one name pattern from names and criteria refs', () => {
    expect(testCommandHelper.namePattern([], [])).toBeNull()
    expect(testCommandHelper.namePattern(['lists'], [])).toBe('(?:lists)')
    const both = testCommandHelper.namePattern(['lists'], ['US-AB1/C1'])!
    expect(both).toBe('(?:lists)|(?:\\[AC:US-AB1/C1\\])')
    expect(new RegExp(both).test('shows [AC:US-AB1/C1]')).toBe(true)
    expect(() => testCommandHelper.namePattern([], ['not a ref'])).toThrow(TypeError)
  })

  test('bun test\'s arguments: reporter, preload, pattern, marker, every path ./-prefixed; the scope when no file', () => {
    expect(testCommandHelper.argv({
      junit: '.viable/tests/j/junit.xml', preload: '@owlmeans/viable-test-kit/preload/unit', pattern: '(?:x)', marker: '--viable-check=j',
      files: ['tests/unit/a.test.ts'], scope: 'tests/unit',
    })).toEqual([
      'test', '--reporter=junit', '--reporter-outfile', '.viable/tests/j/junit.xml', '--preload', '@owlmeans/viable-test-kit/preload/unit',
      '-t', '(?:x)', '--viable-check=j', './tests/unit/a.test.ts',
    ])
    expect(testCommandHelper.argv({ junit: 'j.xml', preload: 'p', files: [], scope: 'tests/e2e/admin' }))
      .toEqual(['test', '--reporter=junit', '--reporter-outfile', 'j.xml', '--preload', 'p', './tests/e2e/admin'])
    // A level over a running stack outlasts the kit's own waits; a unit test keeps bun's limit.
    expect(testCommandHelper.argv({ junit: 'j.xml', preload: 'p', timeoutMs: TEST_CASE_TIMEOUT_MS[TestLevel.Integration], files: [], scope: 'tests/integration' }))
      .toEqual(['test', '--reporter=junit', '--reporter-outfile', 'j.xml', '--preload', 'p', '--timeout', '60000', './tests/integration'])
    expect(TEST_CASE_TIMEOUT_MS[TestLevel.Unit]).toBeUndefined()
  })

  test('a check-job start is read once for every executor: each refusal, then the plan', () => {
    const now = 1_000
    const context = { apps: ['main', 'admin'], idOf: (kind: CheckJobKind) => `${kind}-000000000001`, now }
    const reason = (args: unknown): string | null => {
      const plan = testCommandHelper.checkStart(args, context)

      return 'error' in plan ? `${plan.jobId}|${plan.error}|${plan.reason}` : null
    }
    expect(reason(null)).toBe(`|${CheckJobError.Invalid}|no arguments`)
    expect(reason({ kind: 'lint', deadlineAt: 2_000 })).toStartWith(`|${CheckJobError.Invalid}|kind must be one of unit, integration, e2e, diagnostics`)
    expect(reason({ kind: 'unit' })).toBe(`unit-000000000001|${CheckJobError.Invalid}|deadlineAt must be a time in epoch milliseconds`)
    expect(reason({ kind: 'unit', deadlineAt: now })).toContain('deadlineAt has already passed')
    expect(reason({ kind: 'unit', deadlineAt: 2_000, ai: 'live' })).toContain('ai must be one of scripted, proxied')
    expect(reason({ kind: 'integration', deadlineAt: 2_000, ai: 'proxied' })).toContain('a proxied model serves the e2e level only')
    expect(reason({ kind: 'unit', deadlineAt: 2_000, app: 'shop' })).toContain('the tree serves no app named shop')
    expect(reason({ kind: 'unit', deadlineAt: 2_000, files: ['tests/e2e/a.test.ts'] })).toContain('is not inside tests/unit/')
    expect(reason({ kind: 'unit', deadlineAt: 2_000, files: 'tests/unit/a.test.ts' })).toContain('files must be a list')
    expect(reason({ kind: 'unit', deadlineAt: 2_000, names: [''] })).toContain('names must be non-empty')
    expect(reason({ kind: 'unit', deadlineAt: 2_000, criteria: ['nope'] })).toContain('not <card>/<criterion> refs: nope')
    expect(reason({ kind: 'unit', deadlineAt: 2_000, names: ['(unclosed'] })).toContain('not a test-name pattern')
    expect(reason({ kind: 'unit', deadlineAt: 2_000, stackId: 'stack-000000000000' })).toContain('a unit job runs without a test stack')
    expect(reason({ kind: 'diagnostics', deadlineAt: 2_000, request: '../outside.json' })).toContain('is outside the project')

    expect(testCommandHelper.checkStart({
      kind: 'e2e', deadlineAt: 2_000, ai: 'proxied', app: 'admin', files: ['./tests/e2e/admin/a.test.ts'], names: ['adds'],
      stackId: 'stack-000000000000',
    }, context)).toEqual({
      jobId: 'e2e-000000000001', kind: CheckJobKind.E2e, deadlineAt: 2_000, ai: 'proxied', level: TestLevel.E2e, app: 'admin',
      scope: 'tests/e2e/admin', files: ['tests/e2e/admin/a.test.ts'], pattern: '(?:adds)', stackId: 'stack-000000000000',
    })
    expect(testCommandHelper.checkStart({ kind: 'diagnostics', deadlineAt: 2_000, request: './.viable/diag/r.json' }, context)).toEqual({
      jobId: 'diagnostics-000000000001', kind: CheckJobKind.Diagnostics, deadlineAt: 2_000, request: '.viable/diag/r.json', files: [], pattern: null,
    })
    // A level's kind is the level's own word.
    expect(Object.values(TestLevel).every(level => (Object.values(CheckJobKind) as string[]).includes(level))).toBe(true)
  })
})

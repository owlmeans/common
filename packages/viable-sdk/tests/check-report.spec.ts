import { describe, expect, test } from 'bun:test'
import path from 'node:path'
import { TEST_ARTIFACTS_SIDECAR_VERSION, TestLevel } from '@owlmeans/viable-common'
import { CHECK_CASE_NAMES, checkReportHelper, type CheckReportInput } from '../src/executor/index.js'

/**
 * Reading a finished `bun test` run (`checkReportHelper.compose`, pure): the JUnit file, the log's
 * error blocks, the exit code and the kit's artifacts sidecar into one `TestRunReport`. The log blocks
 * are bun 1.4.5's own format (a file header, then `# Unhandled error between tests` fenced by rules).
 */
const ROOT = '/work/tree'

const junit = (...files: Array<[string, string]>): string => `<?xml version="1.0" encoding="UTF-8"?>
<testsuites name="bun test" tests="${files.length}" assertions="1" failures="0" skipped="0" time="0.01">
${files.map(([file, cases]) => `  <testsuite name="${file}" file="${file}" tests="1" assertions="1" failures="0" skipped="0" time="0.001" hostname="host">
${cases}
  </testsuite>`).join('\n')}
</testsuites>
`

const passing = (name: string, file: string): string =>
  `    <testcase name="${name}" classname="" time="0.0001" file="${file}" line="2" assertions="1" />`

const failing = (name: string, file: string): string =>
  `    <testcase name="${name}" classname="" time="0.0001" file="${file}" line="3" assertions="1">
      <failure type="Error" message="not shown">Error: not shown&#10;      at ${file}:3:9&#10;</failure>
    </testcase>`

const unhandled = (file: string, message: string): string => `
${file}:

# Unhandled error between tests
-------------------------------
1 | throw new Error('${message}')
              ^
error: ${message}
      at /work/tree/${file}:1:11
-------------------------------
`

const input = (patch: Partial<CheckReportInput>): CheckReportInput => ({
  runId: 'e2e-000000000001', level: TestLevel.E2e, junit: null, log: '', exitCode: 0, stopped: false, timedOut: false,
  root: ROOT, logPath: '.viable/tests/e2e-000000000001/output.log', ...patch,
})

describe('viable-sdk — reading a finished test run', () => {
  test('sidecar artifacts attach to their JUnit case by name and file; foreign or escaping ones are dropped', () => {
    const file = 'tests/e2e/order.test.ts'
    const artifacts = path.join(ROOT, '.viable/tests/e2e-000000000001/artifacts')
    const report = checkReportHelper.compose(input({
      junit: junit([file, [passing('lists orders', file), failing('shows the order', file)].join('\n')]),
      exitCode: 1,
      sidecar: {
        version: TEST_ARTIFACTS_SIDECAR_VERSION,
        artifacts: [
          { name: 'shows the order', file, kind: 'screenshot', path: path.join(artifacts, 'shot.png') },
          { name: 'shows the order', kind: 'console', path: '.viable/tests/e2e-000000000001/artifacts/console.log' },
          { name: 'shows the order', file: 'tests/e2e/other.test.ts', kind: 'network', path: path.join(artifacts, 'other.har') },
          { name: 'shows the order', file, kind: 'bogus', path: path.join(artifacts, 'x') },
          { name: 'shows the order', file, kind: 'trace', path: '/etc/passwd' },
        ],
      },
    }))

    expect(report.status).toBe('failed')
    const shown = report.cases.find(item => item.name === 'shows the order')!
    expect(shown.artifacts).toEqual([
      { kind: 'screenshot', path: '.viable/tests/e2e-000000000001/artifacts/shot.png' },
      { kind: 'console', path: '.viable/tests/e2e-000000000001/artifacts/console.log' },
    ])
    expect(report.cases.find(item => item.name === 'lists orders')!.artifacts).toEqual([])
  })

  test('an unhandled error between the tests of a loaded file: failed, a synthetic case, no setup error', () => {
    const file = 'tests/e2e/order.test.ts'
    const report = checkReportHelper.compose(input({
      junit: junit([file, passing('lists orders', file)]),
      log: `bun test v1.4.5\n${unhandled(file, 'late boom')}\n 1 pass\n 0 fail\n 1 error\n`,
      exitCode: 1,
    }))

    expect(report.status).toBe('failed')
    expect(report.setupError).toBeUndefined()
    expect(report.cases.map(item => [item.file, item.name, item.status])).toEqual([
      [file, 'lists orders', 'passed'],
      [file, CHECK_CASE_NAMES.unhandled, 'error'],
    ])
    expect(report.cases[1].message).toContain('late boom')
  })

  test('a file missing from the JUnit report failed to load: error, a load case, the setup error names it', () => {
    const report = checkReportHelper.compose(input({
      junit: junit(['tests/e2e/order.test.ts', passing('lists orders', 'tests/e2e/order.test.ts')]),
      log: unhandled('tests/e2e/broken.test.ts', 'load boom'),
      exitCode: 1,
    }))

    expect(report.status).toBe('error')
    expect(report.setupError).toContain('tests/e2e/broken.test.ts: ')
    expect(report.setupError).toContain('load boom')
    expect(report.cases.find(item => item.name === CHECK_CASE_NAMES.load)).toMatchObject({ file: 'tests/e2e/broken.test.ts', status: 'error' })
  })

  test('a failing exit with no failing case gets a run case and a setup error; stop and deadline say so', () => {
    const file = 'tests/e2e/order.test.ts'
    const quiet = checkReportHelper.compose(input({ junit: junit([file, passing('lists orders', file)]), log: 'preload threw', exitCode: 1 }))
    // Every case passed: a setup or environment problem (`error`), never a case to repair; the setup error says why.
    expect(quiet.status).toBe('error')
    expect(quiet.setupError).toContain('bun test exited 1 with no failing case')
    expect(quiet.cases.find(item => item.name === CHECK_CASE_NAMES.run)?.message).toContain('preload threw')
    // With no case at all, the same exit is an error.
    expect(checkReportHelper.compose(input({ junit: null, log: 'no tests found', exitCode: 1 })).status).toBe('error')

    expect(checkReportHelper.compose(input({ junit: null, exitCode: null, stopped: true })).status).toBe('stopped')
    const late = checkReportHelper.compose(input({ junit: junit([file, passing('lists orders', file)]), exitCode: null, timedOut: true }))
    expect(late.status).toBe('error')
    expect(late.setupError).toContain('deadline')
    expect(checkReportHelper.compose(input({ junit: junit([file, passing('lists orders', file)]), app: 'admin' }))).toMatchObject({
      status: 'passed', app: 'admin', runId: 'e2e-000000000001', level: TestLevel.E2e,
    })
  })

  test('a tail never starts inside a character', () => {
    expect(checkReportHelper.tail('ab€', 3)).toBe('€')
    expect(checkReportHelper.tail('ab€', 2)).toBe('')
    expect(checkReportHelper.tail('short', 4096)).toBe('short')
  })
})

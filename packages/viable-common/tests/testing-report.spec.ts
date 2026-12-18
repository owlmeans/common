import { describe, expect, test } from 'bun:test'
import { TEST_LOG_TAIL_BYTES, TEST_PROBE_TICKET_FILE, TEST_REPORT_CASE_NAMES, TestLevel } from '../src/testing/consts.js'
import { createTestReportHelper, testReportHelper } from '../src/testing/report.js'
import type { TestReportInput } from '../src/testing/report/types.js'
import * as barrel from '../src/index.js'

/**
 * The one reading of a finished `bun test` run every executor uses (C3, C4): JUnit + the log's error
 * blocks (bun 1.4.5's format) + the exit code + the artifacts sidecar → `TestRunReport`. Pure.
 */
const junit = (file: string, cases: string): string => `<?xml version="1.0" encoding="UTF-8"?>
<testsuites name="bun test" tests="1" assertions="1" failures="0" skipped="0" time="0.01">
  <testsuite name="${file}" file="${file}" tests="1" assertions="1" failures="0" skipped="0" time="0.001" hostname="host">
${cases}
  </testsuite>
</testsuites>
`
const passing = (name: string, file: string): string =>
  `    <testcase name="${name}" classname="" time="0.0001" file="${file}" line="2" assertions="1" />`
const failing = (name: string, file: string): string => `    <testcase name="${name}" classname="" time="0.0001" file="${file}" line="3" assertions="1">
      <failure type="Error" message="no">Error: no&#10;      at ${file}:3:9&#10;</failure>
    </testcase>`
const block = (file: string, message: string): string =>
  `\n${file}:\n\n# Unhandled error between tests\n-------------------------------\nerror: ${message}\n-------------------------------\n`

const input = (patch: Partial<TestReportInput>): TestReportInput => ({
  runId: 'r1', level: TestLevel.Integration, junit: null, log: '', exitCode: 0, stopped: false, timedOut: false,
  root: '/w/tree', logPath: '.viable/tests/r1/output.log', ...patch,
})

describe('viable-common - test run report', () => {
  test('the barrel exports the helpers and the constants', () => {
    expect(barrel.testReportHelper).toBe(testReportHelper)
    expect(barrel.TEST_REPORT_CASE_NAMES).toBe(TEST_REPORT_CASE_NAMES)
    expect(barrel.TEST_LOG_TAIL_BYTES).toBe(4096)
    expect(barrel.TEST_PROBE_TICKET_FILE).toBe(TEST_PROBE_TICKET_FILE)
    expect(TEST_PROBE_TICKET_FILE).toBe('viable-probe.json')
  })

  test('an error between the tests of a loaded file is failed plus a synthetic case; a missing file is a load error', () => {
    const file = 'tests/integration/a.test.ts'
    const between = testReportHelper.compose(input({ junit: junit(file, passing('one', file)), log: block(file, 'late'), exitCode: 1 }))
    expect(between.status).toBe('failed')
    expect(between.setupError).toBeUndefined()
    expect(between.cases.map(item => [item.name, item.status])).toEqual([['one', 'passed'], [TEST_REPORT_CASE_NAMES.unhandled, 'error']])

    const load = testReportHelper.compose(input({ junit: junit(file, passing('one', file)), log: block('tests/integration/b.test.ts', 'boom'), exitCode: 1 }))
    expect(load.status).toBe('error')
    expect(load.setupError).toBe('tests/integration/b.test.ts: error: boom')
    expect(load.cases[1]).toMatchObject({ name: TEST_REPORT_CASE_NAMES.load, file: 'tests/integration/b.test.ts', id: `tests/integration/b.test.ts > ${TEST_REPORT_CASE_NAMES.load}` })
  })

  test('an error block whose file header is lost is never read as a load error while files reported cases', () => {
    const file = 'tests/integration/a.test.ts'
    const headless = '\n# Unhandled error between tests\n-------------------------------\nerror: late\n'
      + `      at <anonymous> (/w/tree/${file}:7:3)\n-------------------------------\n`
    // The stack names a reported file: the error is that file's, thrown between its tests.
    const named = testReportHelper.compose(input({ junit: junit(file, passing('one', file)), log: headless, exitCode: 1 }))
    expect([named.status, named.setupError]).toEqual(['failed', undefined])
    expect(named.cases[1]).toMatchObject({ name: TEST_REPORT_CASE_NAMES.unhandled, file })
    // A console line read as a header, the stack naming the reported file: still that file's.
    const misread = testReportHelper.compose(input({
      junit: junit(file, passing('one', file)), log: `loading config.ts:\n${headless}`, exitCode: 1,
    }))
    expect([misread.status, misread.cases[1]?.file]).toEqual(['failed', file])
    // No file named at all, with cases reported: one thrown between tests of an unknown file.
    const unknown = testReportHelper.compose(input({ junit: junit(file, passing('one', file)), log: block('', 'late').replace('\n:\n', '\n'), exitCode: 1 }))
    expect([unknown.status, unknown.setupError]).toEqual(['failed', undefined])
    expect(unknown.cases[1]).toMatchObject({ name: TEST_REPORT_CASE_NAMES.unhandled, file: '' })
    // No case reported: nothing loaded, so it is the load error it always was.
    const none = testReportHelper.compose(input({ junit: null, log: block('', 'boom').replace('\n:\n', '\n'), exitCode: 1 }))
    expect(none.status).toBe('error')
    expect(none.setupError).toContain('error: boom')
  })

  test('status rules: stopped, deadline, no case, a failing case, a quiet failing exit, passed', () => {
    const file = 'tests/integration/a.test.ts'
    expect(testReportHelper.compose(input({ stopped: true, exitCode: null })).status).toBe('stopped')
    expect(testReportHelper.compose(input({ timedOut: true, exitCode: null, junit: junit(file, passing('one', file)) }))).toMatchObject({
      status: 'error', setupError: 'The job passed its deadline and was killed.',
    })
    expect(testReportHelper.compose(input({ exitCode: 1, log: 'no tests' })).status).toBe('error')
    expect(testReportHelper.compose(input({ exitCode: 1, junit: junit(file, failing('two', file)) })).status).toBe('failed')
    const quiet = testReportHelper.compose(input({ exitCode: 1, junit: junit(file, passing('one', file)), log: 'afterAll threw' }))
    expect(quiet.status).toBe('error')
    expect(quiet.cases.at(-1)?.name).toBe(TEST_REPORT_CASE_NAMES.run)
    expect(testReportHelper.compose(input({ junit: junit(file, passing('one', file)), app: 'admin' }))).toEqual({
      runId: 'r1', level: TestLevel.Integration, status: 'passed', logPath: '.viable/tests/r1/output.log', app: 'admin',
      cases: [expect.objectContaining({ name: 'one', status: 'passed' })],
    })
  })

  test('a failing exit with every case passed is a setup problem (error), never failed cases to repair', () => {
    const file = 'tests/integration/a.test.ts'
    // The preload's teardown threw, a hook outside every test failed, the port was taken: the cases all passed.
    const setup = testReportHelper.compose(input({ exitCode: 1, junit: junit(file, passing('one', file)), log: 'error: the database is not reachable' }))
    expect(setup.status).toBe('error')
    expect(setup.setupError).toContain('bun test exited 1 with no failing case')
    expect(setup.setupError).toContain('the database is not reachable')
    expect(setup.cases.map(item => [item.name, item.status])).toEqual([['one', 'passed'], [TEST_REPORT_CASE_NAMES.run, 'error']])

    // A killed process (no exit code) with every case passed reads the same.
    expect(testReportHelper.compose(input({ exitCode: null, junit: junit(file, passing('one', file)) })).status).toBe('error')

    // A failing exit with no setup error stays as it was: an error between tests, or a failed case, is `failed`.
    const between = testReportHelper.compose(input({ junit: junit(file, passing('one', file)), log: block(file, 'late'), exitCode: 1 }))
    expect([between.status, between.setupError]).toEqual(['failed', undefined])
    const red = testReportHelper.compose(input({ exitCode: 1, junit: junit(file, `${passing('one', file)}\n${failing('two', file)}`) }))
    expect([red.status, red.setupError]).toEqual(['failed', undefined])
  })

  test('artifacts attach by id, or by name and file; their paths are made project-relative without the file system', () => {
    const file = 'tests/e2e/a.test.ts'
    const cases = testReportHelper.compose(input({ junit: junit(file, failing('two', file)), exitCode: 1 })).cases
    const sidecar = {
      version: 1,
      artifacts: [
        { name: 'two', file, kind: 'screenshot', path: '/w/tree/.viable/tests/r1/artifacts/a.png' },
        { name: 'two', kind: 'console', path: '.viable/tests/r1/artifacts/../artifacts/c.log' },
        { id: cases[0].id, kind: 'trace', path: '/w/tree/x/../t.zip' },
        { name: 'two', file: 'tests/e2e/b.test.ts', kind: 'log', path: '/w/tree/b.log' },
        { name: 'two', file, kind: 'network', path: '/w/tree/../elsewhere.har' },
        { name: 'two', file, kind: 'video', path: '/w/tree/v.webm' },
        { name: 'two', file, kind: 'aria', path: '/w/tree/.viable/tests/r1/artifacts/aria.yaml' },
      ],
    }
    expect(testReportHelper.attachArtifacts(cases, sidecar, '/w/tree/')[0].artifacts).toEqual([
      { kind: 'screenshot', path: '.viable/tests/r1/artifacts/a.png' },
      { kind: 'console', path: '.viable/tests/r1/artifacts/c.log' },
      { kind: 'trace', path: 't.zip' },
      { kind: 'aria', path: '.viable/tests/r1/artifacts/aria.yaml' },
    ])
    // A host may resolve paths its own way (the Node executors pass theirs).
    const custom = createTestReportHelper({ relativeTo: (_root, path) => `rel:${path}` })
    expect(custom.attachArtifacts(cases, [{ name: 'two', kind: 'log', path: 'x' }], '/w')[0].artifacts).toEqual([{ kind: 'log', path: 'rel:x' }])
  })

  test('a tail keeps the last bytes and never starts inside a character', () => {
    expect(testReportHelper.tail('ab€', 3)).toBe('€')
    expect(testReportHelper.tail('ab€', 2)).toBe('')
    expect(testReportHelper.tail('a😀', 4)).toBe('😀')
    expect(testReportHelper.tail('a😀', 3)).toBe('')
    expect(testReportHelper.tail('x'.repeat(TEST_LOG_TAIL_BYTES + 10)).length).toBe(TEST_LOG_TAIL_BYTES)
    expect(testReportHelper.tail('short')).toBe('short')
  })
})

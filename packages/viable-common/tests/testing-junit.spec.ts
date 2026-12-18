import { describe, expect, test } from 'bun:test'
import { junitHelper } from '../src/testing/junit.js'
import * as barrel from '../src/index.js'

/**
 * `bun test --reporter=junit` output, captured from bun 1.4.5 (hostname neutralised): a file-level
 * `<testsuite>` per file, one nested per `describe`, entities in names and messages, a failure with
 * a stack frame in its body, a skip, a todo, a timeout and a top-level case.
 */
const RUN = `<?xml version="1.0" encoding="UTF-8"?>
<testsuites name="bun test" tests="7" assertions="2" failures="3" skipped="2" time="0.061338513">
  <testsuite name="tests/sample.test.ts" file="tests/sample.test.ts" tests="5" assertions="2" failures="2" skipped="2" time="0.001278878" hostname="host">
    <testsuite name="orders [AC:US-ABCDE/C1]" file="tests/sample.test.ts" line="3" tests="4" assertions="2" failures="1" skipped="2" time="0" hostname="host">
      <testcase name="lists orders [AC:US-ABCDE/C1] &amp; &lt;things&gt;" classname="orders [AC:US-ABCDE/C1]" time="0.00002" file="tests/sample.test.ts" line="4" assertions="1" />
      <testsuite name="nested" file="tests/sample.test.ts" line="7" tests="3" assertions="1" failures="1" skipped="2" time="0" hostname="host">
        <testcase name="fails [AC:US-ABCDE/C2]" classname="nested &gt; orders [AC:US-ABCDE/C1]" time="0.000186" file="tests/sample.test.ts" line="8" assertions="1">
          <failure type="AssertionError" message="expect(received).toEqual(expected)&#10;&#10;  {&#10;-   &quot;a&quot;: 2,&#10;+   &quot;a&quot;: 1,&#10;  }&#10;&#10;- Expected  - 1&#10;+ Received  + 1&#10;">AssertionError: expect(received).toEqual(expected)&#10;&#10;  {&#10;-   &quot;a&quot;: 2,&#10;+   &quot;a&quot;: 1,&#10;  }&#10;&#10;- Expected  - 1&#10;+ Received  + 1&#10;&#10;      at tests/sample.test.ts:9:24&#10;</failure>
        </testcase>
        <testcase name="skipped one" classname="nested &gt; orders [AC:US-ABCDE/C1]" time="0" file="tests/sample.test.ts" line="11" assertions="0">
          <skipped />
        </testcase>
        <testcase name="todo one" classname="nested &gt; orders [AC:US-ABCDE/C1]" time="0" file="tests/sample.test.ts" line="12" assertions="0">
          <skipped message="TODO" />
        </testcase>
      </testsuite>
    </testsuite>
    <testcase name="top-level throws" classname="" time="0.000034" file="tests/sample.test.ts" line="16" assertions="0">
      <failure type="Error" message="boom &quot;quoted&quot; &lt;tag&gt;">Error: boom &quot;quoted&quot; &lt;tag&gt;&#10;      at tests/sample.test.ts:17:40&#10;</failure>
    </testcase>
  </testsuite>
  <testsuite name="tests/second.test.ts" file="tests/second.test.ts" tests="2" assertions="0" failures="1" skipped="0" time="0.050311696" hostname="host">
    <testcase name="slow one" classname="" time="0.05004" file="tests/second.test.ts" line="2" assertions="0">
      <failure type="TimeoutError" message="test timed out" />
    </testcase>
    <testcase name="expected to fail" classname="" time="0.0001" file="tests/second.test.ts" line="3" assertions="0" />
  </testsuite>
</testsuites>
`

describe('viable-common - JUnit reader', () => {
  const { cases, totals, malformed } = junitHelper.parse(RUN)

  test('every case in document order, its suite path read from the nesting', () => {
    expect(malformed).toBeUndefined()
    expect(cases.map(item => [item.file, item.suite, item.name])).toEqual([
      ['tests/sample.test.ts', ['orders [AC:US-ABCDE/C1]'], 'lists orders [AC:US-ABCDE/C1] & <things>'],
      ['tests/sample.test.ts', ['orders [AC:US-ABCDE/C1]', 'nested'], 'fails [AC:US-ABCDE/C2]'],
      ['tests/sample.test.ts', ['orders [AC:US-ABCDE/C1]', 'nested'], 'skipped one'],
      ['tests/sample.test.ts', ['orders [AC:US-ABCDE/C1]', 'nested'], 'todo one'],
      ['tests/sample.test.ts', [], 'top-level throws'],
      ['tests/second.test.ts', [], 'slow one'],
      ['tests/second.test.ts', [], 'expected to fail'],
    ])
    expect(cases[1].id).toBe('tests/sample.test.ts > orders [AC:US-ABCDE/C1] > nested > fails [AC:US-ABCDE/C2]')
  })

  test('statuses: passed, failed, skipped, todo, timed out', () => {
    expect(cases.map(item => item.status)).toEqual(['passed', 'failed', 'skipped', 'todo', 'failed', 'timed-out', 'passed'])
    expect(totals).toEqual({ tests: 7, passed: 2, failures: 3, errors: 0, skipped: 2 })
  })

  test('criteria come from the name and every enclosing suite, each once', () => {
    expect(cases[0].criteria).toEqual(['US-ABCDE/C1'])
    expect(cases[1].criteria).toEqual(['US-ABCDE/C1', 'US-ABCDE/C2'])
    expect(cases[4].criteria).toEqual([])
  })

  test('message, frame, line and duration; entities decoded', () => {
    expect(cases[1].message?.startsWith('expect(received).toEqual(expected)')).toBe(true)
    expect(cases[1].message).toContain('"a": 2')
    expect(cases[1].frame).toBe('tests/sample.test.ts:9:24')
    expect(cases[1].line).toBe(8)
    expect(cases[4].message).toBe('boom "quoted" <tag>')
    expect(cases[4].frame).toBe('tests/sample.test.ts:17:40')
    expect(cases[5].message).toBe('test timed out')
    expect(cases[5].durationMs).toBe(50)
    expect(cases[0].artifacts).toEqual([])
    expect(cases[0].message).toBeUndefined()
  })

  test('Expected and Received lines of a toBe failure; ANSI colours stripped; an <error> element', () => {
    const xml = `<testsuites><testsuite name="a.test.ts" file="a.test.ts">
      <testcase name="adds" time="0.001" line="2"><failure type="AssertionError" message="&#27;[2mexpect(&#27;[0m&#27;[31mreceived&#27;[0m).toBe(expected)&#10;&#10;Expected: &#27;[32m3&#27;[0m&#10;Received: &#27;[31m4&#27;[0m&#10;">at &lt;anonymous&gt; (/abs/node_modules/x/index.js:1:1)&#10;    at &lt;anonymous&gt; (a.test.ts:3:18)</failure></testcase>
      <testcase name="breaks"><error message="ReferenceError: x is not defined" /></testcase>
    </testsuite></testsuites>`
    const parsed = junitHelper.parse(xml)
    expect(parsed.cases[0]).toMatchObject({ status: 'failed', expected: '3', received: '4', frame: 'a.test.ts:3:18', file: 'a.test.ts' })
    expect(parsed.cases[0].message).toBe('expect(received).toBe(expected)\n\nExpected: 3\nReceived: 4')
    expect(parsed.cases[1]).toMatchObject({ status: 'error', message: 'ReferenceError: x is not defined', durationMs: 0 })
    expect(parsed.totals.errors).toBe(1)
  })

  test('a repeated case gets a numbered id; CDATA and comments are read', () => {
    const xml = `<testsuites><!-- run --><testsuite name="b.test.ts">
      <testcase name="same" /><testcase name="same" /><testcase name="cdata"><failure><![CDATA[Error: <raw> & text
  at b.test.ts:4:2]]></failure></testcase>
    </testsuite></testsuites>`
    const parsed = junitHelper.parse(xml)
    expect(parsed.cases.map(item => item.id)).toEqual(['b.test.ts > same', 'b.test.ts > same #2', 'b.test.ts > cdata'])
    expect(parsed.cases[2]).toMatchObject({ message: 'Error: <raw> & text', frame: 'b.test.ts:4:2' })
  })

  test('a root <testsuite> is read as the file level', () => {
    const parsed = junitHelper.parse('<testsuite name="c.test.ts" file="c.test.ts"><testsuite name="d"><testcase name="t" /></testsuite></testsuite>')
    expect(parsed.malformed).toBeUndefined()
    expect(parsed.cases[0]).toMatchObject({ file: 'c.test.ts', suite: ['d'], name: 't', id: 'c.test.ts > d > t' })
  })

  test('never throws: no root, a mismatched or an unclosed tag is malformed, the cases before it kept', () => {
    expect(junitHelper.parse('')).toEqual({ cases: [], totals: { tests: 0, passed: 0, failures: 0, errors: 0, skipped: 0 },
      malformed: 'No <testsuites> or <testsuite> root element' })
    expect(junitHelper.parse('not xml at all').malformed).toBeDefined()
    const mismatched = junitHelper.parse('<testsuites><testsuite name="e.test.ts"><testcase name="ok" /></testcase></testsuites>')
    expect(mismatched.malformed).toBe('</testcase> closes <testsuite>')
    expect(mismatched.cases.map(item => item.name)).toEqual(['ok'])
    const unclosed = junitHelper.parse('<testsuites><testsuite name="f.test.ts"><testcase name="ok" />')
    expect(unclosed.malformed).toBe('<testsuite> is never closed')
    expect(unclosed.cases).toHaveLength(1)
  })

  test('never throws on a character reference that names no character: it stays as written', () => {
    const xml = `<testsuites><testsuite name="tests/a.test.ts" file="tests/a.test.ts">
  <testcase name="big &#x110000; huge &#99999999; pair &#xD800; ok &#x41;" classname="" time="0" file="tests/a.test.ts" line="1">
    <failure message="&#99999999999999999999;">x</failure>
  </testcase>
</testsuite></testsuites>`
    const parsed = junitHelper.parse(xml)
    expect(parsed.malformed).toBeUndefined()
    expect(parsed.cases[0]?.name).toBe('big &#x110000; huge &#99999999; pair &#xD800; ok A')
    expect(parsed.cases[0]?.message).toBe('&#99999999999999999999;')
  })

  test('exported through the barrel', () => {
    expect(barrel.junitHelper).toBe(junitHelper)
  })
})

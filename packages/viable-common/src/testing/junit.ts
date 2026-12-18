import { textUtils } from '../utils/text.js'
import { criteriaTagHelper } from './tags.js'
import { XML_CHARACTER_REFERENCE, XML_ENTITIES, XML_TOKEN } from './junit/consts.local.js'
import type { JunitHelper, JunitTotals } from './junit/types.js'
import type { CaseVerdict, XmlNode, XmlTree } from './junit/types.local.js'
import type { TestCaseResult } from './types.js'

export const createJunitHelper = (): JunitHelper => {
  /** A numeric reference's character — kept as written when it names no Unicode scalar value (past U+10FFFF, a surrogate). */
  const character = (whole: string, code: number): string =>
    Number.isSafeInteger(code) && code <= 0x10ffff && (code < 0xd800 || code > 0xdfff) ? String.fromCodePoint(code) : whole

  const decode = (text: string): string => text.replace(XML_CHARACTER_REFERENCE, (whole, body: string) => {
    if (body.startsWith('#x')) return character(whole, Number.parseInt(body.slice(2), 16))
    if (body.startsWith('#')) return character(whole, Number.parseInt(body.slice(1), 10))

    return XML_ENTITIES[body] ?? whole
  })

  const stripAnsi = textUtils.stripAnsi

  const attrsOf = (source: string): Map<string, string> => {
    const attrs = new Map<string, string>()
    for (const match of source.matchAll(/([^\s=/>]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) {
      attrs.set(match[1], decode(match[2] ?? match[3] ?? ''))
    }

    return attrs
  }

  /** The element tree of `xml`, and the first fault met while reading it. */
  const treeOf = (xml: string): XmlTree => {
    const root: XmlNode = { name: '#document', attrs: new Map(), children: [], text: '' }
    const stack: XmlNode[] = [root]
    let at = 0
    let fault: string | undefined
    for (const match of xml.matchAll(XML_TOKEN)) {
      const top = stack[stack.length - 1]
      top.text += decode(xml.slice(at, match.index))
      at = match.index + match[0].length
      if (match[1] != null) {
        top.text += match[1]
        continue
      }
      const name = match[3]
      if (name == null) continue
      if (match[2] === '/') {
        if (top.name !== name) {
          fault = `</${name}> closes <${top.name}>`
          break
        }
        stack.pop()
        continue
      }
      const node: XmlNode = { name, attrs: attrsOf(match[4] ?? ''), children: [], text: '' }
      top.children.push(node)
      if (match[5] !== '/') stack.push(node)
    }
    if (fault == null && stack.length > 1) fault = `<${stack[stack.length - 1].name}> is never closed`

    return { root, fault }
  }

  const childOf = (node: XmlNode, name: string): XmlNode | undefined => node.children.find(child => child.name === name)

  const lineAfter = (text: string, label: string): string | undefined => {
    const match = new RegExp(`^\\s*${label}:\\s?(.*)$`, 'm').exec(text)
    const value = match?.[1]?.trim()

    return value == null || value === '' ? undefined : value
  }

  const frameOf = (text: string, file: string): string | undefined => {
    const frames = [...text.matchAll(/^\s*at\s+(?:.*?\()?([^\s()]+:\d+:\d+)\)?\s*$/gm)].map(match => match[1])
      .filter(frame => !frame.includes('node_modules'))

    return frames.find(frame => frame.startsWith(file)) ?? frames[0]
  }

  const statusOf = (node: XmlNode): CaseVerdict => {
    const failure = childOf(node, 'failure')
    if (failure != null) {
      const timedOut = failure.attrs.get('type') === 'TimeoutError' || failure.attrs.get('message') === 'test timed out'

      return { status: timedOut ? 'timed-out' : 'failed', result: failure }
    }
    const error = childOf(node, 'error')
    if (error != null) return { status: 'error', result: error }
    const skipped = childOf(node, 'skipped')
    if (skipped != null) return { status: skipped.attrs.get('message') === 'TODO' ? 'todo' : 'skipped' }

    return { status: 'passed' }
  }

  const caseOf = (node: XmlNode, file: string, suite: string[]): TestCaseResult => {
    const name = node.attrs.get('name') ?? ''
    const line = Number.parseInt(node.attrs.get('line') ?? '', 10)
    const seconds = Number.parseFloat(node.attrs.get('time') ?? '')
    const { status, result } = statusOf(node)
    const item: TestCaseResult = {
      id: '',
      file: node.attrs.get('file') ?? file,
      suite,
      name,
      criteria: [...new Set([...suite, name].flatMap(criteriaTagHelper.refsOf))],
      status,
      durationMs: Number.isFinite(seconds) ? Math.round(seconds * 1000) : 0,
      artifacts: [],
    }
    if (Number.isFinite(line)) item.line = line
    if (result != null) {
      const body = stripAnsi(result.text)
      const text = stripAnsi(result.attrs.get('message') ?? '')
      const message = text.trim() !== '' ? text.trim() : body.split('\n').map(part => part.trim()).find(part => part !== '')
      if (message != null) item.message = message
      const expected = lineAfter(text, 'Expected') ?? lineAfter(body, 'Expected')
      const received = lineAfter(text, 'Received') ?? lineAfter(body, 'Received')
      const frame = frameOf(body, item.file)
      if (expected != null) item.expected = expected
      if (received != null) item.received = received
      if (frame != null) item.frame = frame
    }

    return item
  }

  /** The cases under `node`: a file-level suite names the file, every suite below it is one `describe`. */
  const collect = (node: XmlNode, file: string | null, suite: string[], cases: TestCaseResult[]): void => {
    for (const child of node.children) {
      if (child.name === 'testsuites') {
        collect(child, null, [], cases)
      } else if (child.name === 'testsuite') {
        if (file == null) {
          collect(child, child.attrs.get('file') ?? child.attrs.get('name') ?? '', [], cases)
        } else {
          collect(child, file, [...suite, child.attrs.get('name') ?? ''], cases)
        }
      } else if (child.name === 'testcase') {
        cases.push(caseOf(child, file ?? '', suite))
      }
    }
  }

  const totalsOf = (cases: TestCaseResult[]): JunitTotals => ({
    tests: cases.length,
    passed: cases.filter(item => item.status === 'passed').length,
    failures: cases.filter(item => item.status === 'failed' || item.status === 'timed-out').length,
    errors: cases.filter(item => item.status === 'error').length,
    skipped: cases.filter(item => item.status === 'skipped' || item.status === 'todo').length,
  })

  const parse: JunitHelper['parse'] = xml => {
    const { root, fault } = treeOf(xml)
    const cases: TestCaseResult[] = []
    collect(root, null, [], cases)
    const seen = new Map<string, number>()
    for (const item of cases) {
      const base = [item.file, ...item.suite, item.name].join(' > ')
      const count = (seen.get(base) ?? 0) + 1
      seen.set(base, count)
      item.id = count === 1 ? base : `${base} #${count}`
    }
    const rooted = root.children.some(child => child.name === 'testsuites' || child.name === 'testsuite')
    const malformed = fault ?? (rooted ? undefined : 'No <testsuites> or <testsuite> root element')

    return malformed == null ? { cases, totals: totalsOf(cases) } : { cases, totals: totalsOf(cases), malformed }
  }

  return { parse }
}

export const junitHelper = createJunitHelper()

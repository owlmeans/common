import { describe, expect, test } from 'bun:test'
import { SLOT_RUNTIME_CAPABILITIES, SlotRuntimeCapability, searchScopeHelper, sourceTextHelper } from '../src/index.js'

const text = ['import a from \'a\'', '', 'export const one = () => {', '  return a(1)', '}', '', 'export const two = () => a(2)', ''].join('\n')

describe('viable-common - the source tools', () => {
  test('a search is literal unless asked, says why a query cannot be used, and shows the lines around', () => {
    const literal = sourceTextHelper.compile({ query: 'a(1)' }) as RegExp
    expect(sourceTextHelper.hitsOf(text, literal, 1))
      .toEqual([{ line: 4, text: '  return a(1)', before: ['export const one = () => {'], after: ['}'] }])
    expect(sourceTextHelper.compile({ query: 'a(', regex: true })).toEqual(expect.any(String))
    expect(sourceTextHelper.compile({ query: '' })).toBe('the query is empty')
    expect(sourceTextHelper.compile({ query: 'x*', regex: true })).toBe('the query matches everything')
    expect(sourceTextHelper.hitsOf(text, sourceTextHelper.compile({ query: 'EXPORT' }) as RegExp).map(hit => hit.line)).toEqual([3, 7])
    expect(sourceTextHelper.hitsOf(text, sourceTextHelper.compile({ query: 'EXPORT', caseSensitive: true }) as RegExp)).toEqual([])
  })

  test('a range stays inside the file and says how long the file is', () => {
    expect(sourceTextHelper.slice(text, 3, 2)).toEqual({ text: 'export const one = () => {\n  return a(1)', from: 3, to: 4, total: 7 })
    expect(sourceTextHelper.slice(text, 99).from).toBe(7)
    expect(sourceTextHelper.slice('')).toEqual({ text: '', from: 0, to: 0, total: 0 })
  })

  test('edits apply together or not at all, on the text the earlier ones left', () => {
    expect(sourceTextHelper.edit('a b', [{ find: 'a', replace: 'c' }, { find: 'c b', replace: 'done' }])).toEqual({ text: 'done' })
    expect(sourceTextHelper.edit('a a', [{ find: 'a', replace: 'b' }])).toEqual({ failed: { index: 0, reason: 'ambiguous', count: 2 } })
    expect(sourceTextHelper.edit('a a', [{ find: 'a', replace: '$&', all: true }])).toEqual({ text: '$& $&' })
    expect(sourceTextHelper.edit('a', [{ find: '', replace: 'b' }]).failed?.reason).toBe('empty')
  })

  test('a file keeps its line endings', () => {
    expect(sourceTextHelper.edit('a\r\nb\r\n', [{ find: 'a\nb', replace: 'c\nd\ne' }])).toEqual({ text: 'c\r\nd\r\ne\r\n' })
  })

  test('a missed edit is told the closest passage and what differs', () => {
    expect(sourceTextHelper.edit(text, [{ find: 'export const one = () => {\n    return a(1)\n}', replace: '' }]).failed)
      .toEqual({ index: 0, reason: 'missing', count: 0,
        nearest: { line: 3, text: 'export const one = () => {\n  return a(1)\n}', differs: 'whitespace' } })
    expect(sourceTextHelper.edit(text, [{ find: 'export const one = () => {\n  return a(3)', replace: '' }]).failed?.nearest)
      .toEqual({ line: 3, text: 'export const one = () => {\n  return a(1)', differs: 'text' })
    expect(sourceTextHelper.edit(text, [{ find: 'nothing like it', replace: '' }]).failed?.nearest).toBeUndefined()
  })

  test('a search enters an installed package or a scope of them when it is named, and no other installed or built folder', () => {
    const named = ['node_modules/@own/kit', 'node_modules/.bun/kit@1/node_modules/kit/build', 'sources/web/node_modules/kit']
    expect(searchScopeHelper.namedOf([...named, 'sources', 'node_modules', 'node_modules/.bun', 'node_modules/kit/node_modules']))
      .toEqual(named)
    expect(searchScopeHelper.namedOf(['node_modules/@own'])).toEqual(['node_modules/@own'])
    expect(searchScopeHelper.closed('node_modules/@own/kit/build', ['node_modules/@own'])).toBe(false)
    expect(searchScopeHelper.closed('node_modules/@own/kit/node_modules/deep', ['node_modules/@own'])).toBe(true)
    expect(searchScopeHelper.closed('node_modules/@other/kit', ['node_modules/@own'])).toBe(true)
    expect(searchScopeHelper.closed('node_modules/@own/kit/build', named)).toBe(false)
    expect(searchScopeHelper.closed('node_modules/@own/kit/node_modules/deep', named)).toBe(true)
    expect(searchScopeHelper.closed('node_modules/@own/kits', named)).toBe(true)
    expect(searchScopeHelper.closed('sources/web/build', named)).toBe(true)
    expect(searchScopeHelper.closed('sources/web/src')).toBe(false)
    // What a test run kept is read by whoever names it, and never comes up in a search of the project.
    expect(searchScopeHelper.namedOf(['.viable/tests/e2e-1/artifacts', '.viable/scratch', '.viable'])).toEqual(['.viable/tests/e2e-1/artifacts'])
    expect(searchScopeHelper.closed('.viable/tests/e2e-1/artifacts/a', ['.viable/tests/e2e-1'])).toBe(false)
    expect(searchScopeHelper.closed('.viable/tests/e2e-1')).toBe(true)
  })

  test('no runtime claims the tools by default', () => {
    expect(SLOT_RUNTIME_CAPABILITIES).not.toContain(SlotRuntimeCapability.SourceTools)
  })
})

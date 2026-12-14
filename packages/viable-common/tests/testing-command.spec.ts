import { describe, expect, test } from 'bun:test'
import { TestLevel } from '../src/testing/consts.js'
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
  })
})

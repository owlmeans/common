import { describe, expect, test } from 'bun:test'
import { criteriaTagHelper } from '@owlmeans/viable-common'
import { testCriteriaHelper } from '../src/criteria.js'

/** Criterion tags in test names — written by the kit, read back by the contract's helper. Offline. */

describe('viable-test-kit — criteria tags', () => {
  test('a tagged name reads back to its refs and is selected by their name pattern', () => {
    const name = testCriteriaHelper.name('a member sees only their organization\'s tasks', 'US-ABCDE', ['C1', 'F2.C3'])

    expect(name).toBe('a member sees only their organization\'s tasks [AC:US-ABCDE/C1] [AC:US-ABCDE/F2.C3]')
    expect(testCriteriaHelper.refsOf(name)).toEqual(['US-ABCDE/C1', 'US-ABCDE/F2.C3'])
    expect(criteriaTagHelper.refsOf(name)).toEqual(['US-ABCDE/C1', 'US-ABCDE/F2.C3'])
    const pattern = new RegExp(criteriaTagHelper.namePattern(['US-ABCDE/F2.C3']))
    expect(pattern.test(name)).toBe(true)
    expect(pattern.test(testCriteriaHelper.name('another', 'US-ABCDE', 'C1'))).toBe(false)
  })

  test('refs round-trip through tagged names', () => {
    const refs = ['US-1/C1', 'WC-2/shop.C2']
    const name = testCriteriaHelper.tagged('two cards', refs)

    expect(name).toBe('two cards [AC:US-1/C1] [AC:WC-2/shop.C2]')
    expect(testCriteriaHelper.refsOf(name)).toEqual(refs)
  })

  test('refuses what a tag cannot carry', () => {
    expect(() => testCriteriaHelper.name('t', 'US 1', 'C1')).toThrow(TypeError)
    expect(() => testCriteriaHelper.name('t', 'US-1', [])).toThrow(TypeError)
    expect(() => testCriteriaHelper.tagged('t', ['no-ref'])).toThrow(TypeError)
  })
})

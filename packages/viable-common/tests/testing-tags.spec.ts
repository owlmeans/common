import { describe, expect, test } from 'bun:test'
import { criteriaTagHelper } from '../src/testing/tags.js'
import * as barrel from '../src/index.js'

describe('viable-common - criteria tags', () => {
  test('a tag and a ref of every criterion id shape', () => {
    expect(criteriaTagHelper.tag('US-ABCDE', 'C1')).toBe('[AC:US-ABCDE/C1]')
    expect(criteriaTagHelper.ref('SPEC-QWERT', 'F2.C3')).toBe('SPEC-QWERT/F2.C3')
    expect(criteriaTagHelper.tag('SPEC-QWERT', 'X.C1')).toBe('[AC:SPEC-QWERT/X.C1]')
    expect(criteriaTagHelper.tag('SPEC-QWERT', 'shop.C2')).toBe('[AC:SPEC-QWERT/shop.C2]')
  })

  test('a code or an id a tag cannot carry throws', () => {
    for (const [card, id] of [['', 'C1'], ['US ABC', 'C1'], ['US/1', 'C1'], ['US-1', ''], ['US-1', 'C]1'], ['-US', 'C1']]) {
      expect(() => criteriaTagHelper.tag(card, id)).toThrow(TypeError)
    }
  })

  test('tagOf and refOf answer null where tag and ref throw, and the same text where they do not', () => {
    for (const [card, id] of [['US-ABCDE', 'C1'], ['SPEC-QWERT', 'F2.C3'], ['SPEC-QWERT', 'shop.C2']]) {
      expect(criteriaTagHelper.tagOf(card, id)).toBe(criteriaTagHelper.tag(card, id))
      expect(criteriaTagHelper.refOf(card, id)).toBe(criteriaTagHelper.ref(card, id))
    }
    for (const [card, id] of [['', 'C1'], ['US ABC', 'C1'], ['US/1', 'C1'], ['US-1', ''], ['US-1', 'C]1'], ['-US', 'C1']]) {
      expect(criteriaTagHelper.tagOf(card, id)).toBeNull()
      expect(criteriaTagHelper.refOf(card, id)).toBeNull()
      // The throwing pair is unchanged.
      expect(() => criteriaTagHelper.ref(card, id)).toThrow(TypeError)
    }
  })

  test('refs read back from text, in order, each once', () => {
    const name = 'shows totals [AC:US-ABCDE/C2] [AC:US-ABCDE/C1] and [AC:US-ABCDE/C2] [AC:bad] [AC-US-1/C1] [ac:US-1/C1]'
    expect(criteriaTagHelper.refsOf(name)).toEqual(['US-ABCDE/C2', 'US-ABCDE/C1'])
    expect(criteriaTagHelper.refsOf('no tags')).toEqual([])
    for (const [card, id] of [['US-ABCDE', 'C1'], ['SPEC-Q', 'F1.C2'], ['SPEC-Q', 'shop.C9']]) {
      expect(criteriaTagHelper.refsOf(`a ${criteriaTagHelper.tag(card, id)} b`)).toEqual([criteriaTagHelper.ref(card, id)])
    }
  })

  test('an induced criterion\'s id (its gap\'s, G3 or F2.G3) round-trips through a tag like any other', () => {
    for (const [card, id] of [['US-1', 'G3'], ['SPEC-Q', 'F2.G3']]) {
      const tag = criteriaTagHelper.tag(card, id)
      expect(tag).toBe(`[AC:${card}/${id}]`)
      expect(criteriaTagHelper.refsOf(`a ${tag} b`)).toEqual([`${card}/${id}`])
      expect(criteriaTagHelper.parseRef(`${card}/${id}`)).toEqual({ card, criterion: id })
      expect(new RegExp(criteriaTagHelper.namePattern([`${card}/${id}`])).test(`x ${tag} y`)).toBe(true)
    }
  })

  test('parseRef splits a ref and refuses anything else', () => {
    expect(criteriaTagHelper.parseRef('US-ABCDE/F1.C2')).toEqual({ card: 'US-ABCDE', criterion: 'F1.C2' })
    for (const bad of ['US-ABCDE', '/C1', 'US/', 'a/b/c', '[AC:US/C1]', '']) expect(criteriaTagHelper.parseRef(bad)).toBeNull()
  })

  test('a test-name pattern selects exactly the tagged tests', () => {
    const pattern = new RegExp(criteriaTagHelper.namePattern(['US-ABCDE/C1', 'SPEC-Q/F1.C2', 'US-ABCDE/C1']))
    expect(pattern.test('lists [AC:US-ABCDE/C1]')).toBe(true)
    expect(pattern.test('x [AC:SPEC-Q/F1.C2] y')).toBe(true)
    expect(pattern.test('x [AC:SPEC-Q/F1xC2] y')).toBe(false)
    expect(pattern.test('lists [AC:US-ABCDE/C12]')).toBe(false)
    expect(pattern.test('lists US-ABCDE/C1')).toBe(false)
    expect(() => criteriaTagHelper.namePattern([])).toThrow(TypeError)
    expect(() => criteriaTagHelper.namePattern(['not a ref'])).toThrow(TypeError)
  })

  test('exported through the barrel', () => {
    expect(barrel.criteriaTagHelper).toBe(criteriaTagHelper)
    expect(typeof barrel.criteriaTagHelper.tagOf).toBe('function')
    expect(typeof barrel.criteriaTagHelper.refOf).toBe('function')
  })
})

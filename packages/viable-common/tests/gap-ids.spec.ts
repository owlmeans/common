import { describe, expect, test } from 'bun:test'
import Ajv from 'ajv'
import { CARD_GAPS_VERSION } from '../src/gaps/consts.js'
import { gapIdHelper } from '../src/gaps/ids.js'
import { CardGapsDocumentSchema } from '../src/gaps/schemas.js'
import type { CardGapsDocument, Gap, GapStatus } from '../src/gaps/types.js'

const gap = (id: string, status: GapStatus = 'open'): Gap => ({ id, status, kind: 'failing-test', evidence: [] })
const documentOf = (...gaps: Gap[]): CardGapsDocument => ({ version: CARD_GAPS_VERSION, gaps })

describe('viable-common - gapIdHelper', () => {
  test('the next id is past everything given: the gaps held, the mark, the taken ones', () => {
    expect(gapIdHelper.nextId(null)).toBe('G1')
    expect(gapIdHelper.nextId(documentOf(gap('G2'), gap('G10')))).toBe('G11')
    expect(gapIdHelper.nextId({ ...documentOf(gap('G2')), issued: 7 })).toBe('G8')
    expect(gapIdHelper.nextId(documentOf(gap('G2')), ['G4', 'note'])).toBe('G5')
    expect(gapIdHelper.numberOf('G12')).toBe(12)
    expect(gapIdHelper.numberOf('C12')).toBe(0)
  })

  test('only fixed gaps go — all, or the ones named — and their ids stay given', () => {
    const held = documentOf(gap('G1', 'fixed'), gap('G2'), gap('G3', 'waived'), gap('G4', 'fixed'))
    const all = gapIdHelper.withoutFixed(held)
    expect(all.gaps.map(entry => entry.id)).toEqual(['G2', 'G3'])
    expect(all.issued).toBe(4)
    expect(gapIdHelper.nextId(all)).toBe('G5')

    const one = gapIdHelper.withoutFixed(held, ['G1', 'G2', 'G3'])
    expect(one.gaps.map(entry => entry.id)).toEqual(['G2', 'G3', 'G4'])
    // The highest gap still held says what was given: no mark is written.
    expect(one).not.toHaveProperty('issued')
    expect(gapIdHelper.withoutFixed(one).issued).toBe(4)
  })

  test('a mark never falls, whatever the next version says', () => {
    const before = { ...documentOf(gap('G2')), issued: 9 }
    expect(gapIdHelper.carry(before, documentOf(gap('G2'))).issued).toBe(9)
    expect(gapIdHelper.carry(before, { ...documentOf(gap('G2')), issued: 3 }).issued).toBe(9)
    expect(gapIdHelper.carry(null, documentOf(gap('G1')))).toEqual(documentOf(gap('G1')))
  })

  test('the stored shape takes the mark', () => {
    const valid = new Ajv().compile(CardGapsDocumentSchema)
    expect(valid({ ...documentOf(), issued: 4 })).toBe(true)
    expect(valid(documentOf(gap('G1')))).toBe(true)
    expect(valid({ ...documentOf(), issued: -1 })).toBe(false)
  })
})

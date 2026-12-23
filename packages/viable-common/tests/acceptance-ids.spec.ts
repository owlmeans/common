import { describe, expect, test } from 'bun:test'
import Ajv from 'ajv'
import { acceptanceIdHelper } from '../src/acceptance/ids.js'
import { AcceptanceDocumentSchema } from '../src/acceptance/schemas.js'
import type { AcceptanceCriterion, AcceptanceDocument, AcceptanceFlow } from '../src/acceptance/types.js'
import * as barrel from '../src/index.js'

const criterion = (id: string): AcceptanceCriterion => ({
  id, statement: `${id} holds`, kind: 'rule', requirements: [], verify: ['unit'], status: 'unverified',
})

const flow = (id: string, criteria: string[], patch: Partial<AcceptanceFlow> = {}): AcceptanceFlow => ({
  id, title: `${id} title`, narrative: `${id} narrative`, requirements: [], criteria: criteria.map(criterion), ...patch,
})

const doc = (...flows: AcceptanceFlow[]): AcceptanceDocument => ({ version: 1, flows })

const without = (document: AcceptanceDocument, id: string): AcceptanceDocument => ({
  ...document,
  flows: document.flows.filter(entry => entry.id !== id)
    .map(entry => ({ ...entry, criteria: entry.criteria.filter(item => item.id !== id) })),
})

const valid = new Ajv({ allErrors: true, strict: false }).compile(AcceptanceDocumentSchema)

/** One rule for new acceptance ids (C10): an id once given is never given again. */
describe('viable-common - acceptance ids', () => {
  test('the barrel exports the helper', () => {
    expect(barrel.acceptanceIdHelper).toBe(acceptanceIdHelper)
    expect(typeof barrel.createAcceptanceIdHelper).toBe('function')
  })

  test('a document without marks: past the highest id it names, per kind', () => {
    const story = doc(flow('F1', ['C1', 'C3']))
    expect(acceptanceIdHelper.nextCriterionId(story)).toBe('C4')
    expect(acceptanceIdHelper.nextFlowId(story)).toBe('F2')
    const monolith = doc(flow('F1', ['F1.C1', 'F1.C2']), flow('F3', ['F3.C1'], { dependsOn: ['F1'] }), flow('X', ['X.C4']), flow('shop', ['shop.C2']))
    expect(acceptanceIdHelper.nextCriterionId(monolith, 'F1')).toBe('F1.C3')
    expect(acceptanceIdHelper.nextCriterionId(monolith, 'F3')).toBe('F3.C2')
    expect(acceptanceIdHelper.nextCriterionId(monolith, 'X')).toBe('X.C5')
    expect(acceptanceIdHelper.nextCriterionId(monolith, 'shop')).toBe('shop.C3')
    expect(acceptanceIdHelper.nextCriterionId(monolith, 'F9')).toBe('F9.C1')
    expect(acceptanceIdHelper.nextFlowId(monolith)).toBe('F4')
    expect(acceptanceIdHelper.nextCriterionId(null)).toBe('C1')
    expect(acceptanceIdHelper.nextFlowId(undefined)).toBe('F1')
  })

  test('a removed highest id is never given again once the write carries the marks', () => {
    const before = doc(flow('F1', ['C1', 'C2', 'C3']))
    const after = acceptanceIdHelper.carry(before, without(before, 'C3'))
    expect(after.issued).toEqual({ flows: 1, criteria: 3 })
    expect(acceptanceIdHelper.nextCriterionId(after)).toBe('C4')
    expect(valid(after)).toBe(true)

    const monolith = doc(flow('F1', ['F1.C1']), flow('F2', ['F2.C1', 'F2.C2']))
    const dropped = acceptanceIdHelper.carry(monolith, without(without(monolith, 'F2.C2'), 'F2'))
    expect(dropped.issued).toEqual({ flows: 2, flowCriteria: { F1: 1, F2: 2 } })
    expect(acceptanceIdHelper.nextFlowId(dropped)).toBe('F3')
    expect(acceptanceIdHelper.nextCriterionId(dropped, 'F2')).toBe('F2.C3')
    // Marks only rise: a later write of an emptier document keeps them, and carries the marks of the one before.
    const later = acceptanceIdHelper.carry(dropped, doc())
    expect(later.issued).toEqual(dropped.issued)
  })

  test('minting records the id, so the next mint moves on even before the criterion is added', () => {
    const story = doc(flow('F1', ['C1']))
    const first = acceptanceIdHelper.mintCriterionId(story)
    expect(first.id).toBe('C2')
    expect(first.document.issued).toEqual({ flows: 1, criteria: 2 })
    expect(acceptanceIdHelper.mintCriterionId(first.document).id).toBe('C3')
    expect(story.issued).toBeUndefined()

    const flowMint = acceptanceIdHelper.mintFlowId(doc(flow('F1', ['F1.C1']), flow('F2', [])))
    expect(flowMint.id).toBe('F3')
    expect(flowMint.document.issued).toEqual({ flows: 3, flowCriteria: { F1: 1 } })
    expect(acceptanceIdHelper.mintCriterionId(flowMint.document, 'F3').id).toBe('F3.C1')
  })

  test('ids named anywhere count: dependsOn, refs ending on an id, and the taken ones', () => {
    const named = doc(flow('F1', ['C1'], { dependsOn: ['F6'] }))
    named.flows[0]!.criteria[0]!.statement = 'replaces US-ABCDE/C7'
    expect(acceptanceIdHelper.nextFlowId(named)).toBe('F7')
    expect(acceptanceIdHelper.nextCriterionId(named)).toBe('C8')
    expect(acceptanceIdHelper.nextCriterionId(doc(flow('F1', ['C1'])), undefined, ['US-ABCDE/C9', 'tests/e2e/a.test.ts'])).toBe('C10')
    expect(acceptanceIdHelper.nextCriterionId(doc(flow('F1', ['F1.C1'])), 'F2', ['F2.C4'])).toBe('F2.C5')
    expect(acceptanceIdHelper.nextFlowId(doc(), ['F5.C1'])).toBe('F6')
  })

  test('stored marks stand above the names, and a broken mark counts as none', () => {
    const marked: AcceptanceDocument = { ...doc(flow('F1', ['C1'])), issued: { flows: 4, criteria: 9, flowCriteria: { F2: 3 } } }
    expect(valid(marked)).toBe(true)
    expect(acceptanceIdHelper.nextCriterionId(marked)).toBe('C10')
    expect(acceptanceIdHelper.nextFlowId(marked)).toBe('F5')
    expect(acceptanceIdHelper.nextCriterionId(marked, 'F2')).toBe('F2.C4')
    const broken = { ...doc(flow('F1', ['C2'])), issued: { criteria: -1, flows: 1.5, flowCriteria: { F1: Number.NaN } } } as AcceptanceDocument
    expect(acceptanceIdHelper.issuedOf(broken)).toEqual({ flows: 1, criteria: 2 })
    // A number too large to count on is no mark.
    expect(acceptanceIdHelper.nextCriterionId(doc(flow('F1', ['C1', 'C99999999999999999999'])))).toBe('C2')
  })

  test('an induced criterion carries its gap\'s id (G3, F2.G3): it matches the id rule and never raises a C mark', () => {
    const induced = doc(flow('F1', ['C1', 'G3']), flow('F2', ['F2.C2', 'F2.G7']))
    induced.flows[0]!.criteria[1]!.gap = 'G3'
    induced.flows[1]!.criteria[1]!.gap = 'G7'
    expect(valid(induced)).toBe(true)
    expect(acceptanceIdHelper.nextCriterionId(induced)).toBe('C2')
    expect(acceptanceIdHelper.nextCriterionId(induced, 'F2')).toBe('F2.C3')
    expect(acceptanceIdHelper.issuedOf(induced)).toEqual({ flows: 2, criteria: 1, flowCriteria: { F2: 2 } })
    expect(acceptanceIdHelper.nextCriterionId(doc(flow('F1', ['G12'])), undefined, ['US-1/G40', 'G9'])).toBe('C1')
  })

  test('the schema: marks are optional, whole and non-negative, keyed by flow ids only', () => {
    expect(valid(doc(flow('F1', ['C1'])))).toBe(true)
    expect(valid({ ...doc(), issued: {} })).toBe(true)
    expect(valid({ ...doc(), issued: { criteria: -1 } })).toBe(false)
    expect(valid({ ...doc(), issued: { flows: 1.5 } })).toBe(false)
    expect(valid({ ...doc(), issued: { flowCriteria: { 'not a flow': 1 } } })).toBe(false)
    expect(valid({ ...doc(), issued: { other: 1 } })).toBe(false)
  })
})

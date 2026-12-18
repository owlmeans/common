import { describe, expect, test } from 'bun:test'
import Ajv from 'ajv'
import { AcceptanceSlicesInvalid } from '../src/acceptance/errors.js'
import { AcceptanceDocumentSchema } from '../src/acceptance/schemas.js'
import { makeAcceptanceModel } from '../src/acceptance/slices.js'
import type { AcceptanceCriterion, AcceptanceDocument, AcceptanceFlow } from '../src/acceptance/types.js'
import * as barrel from '../src/index.js'

const criterion = (id: string, requirements: string[] = []): AcceptanceCriterion => ({
  id, statement: `${id} holds`, kind: 'rule', requirements, verify: ['unit'], status: 'unverified',
})

const flow = (id: string, patch: Partial<AcceptanceFlow> = {}): AcceptanceFlow => ({
  id, title: `${id} title`, narrative: `${id} narrative`, requirements: [], criteria: [], ...patch,
})

const doc = (...flows: AcceptanceFlow[]): AcceptanceDocument => ({ version: 1, flows })

const order = (value: AcceptanceDocument): string[] => makeAcceptanceModel(value).slicePlan().slices.map(slice => slice.flow)

describe('viable-common - acceptance slices', () => {
  test('the barrel exports the model, the error and the pattern', () => {
    expect(barrel.makeAcceptanceModel).toBe(makeAcceptanceModel)
    expect('acceptanceHelper' in barrel).toBe(false)
    expect(barrel.AcceptanceSlicesInvalid).toBe(AcceptanceSlicesInvalid)
    expect(barrel.ACCEPTANCE_SLICE_FLOW_PATTERN).toBe('^F[0-9]+$')
  })

  test('a story card: one slice F1 with its C<n> criteria', () => {
    const plan = makeAcceptanceModel(doc(flow('F1', { requirements: ['R1'], criteria: [criterion('C1', ['R2']), criterion('C2')] }))).slicePlan()
    expect(plan.slices).toEqual([{
      flow: 'F1', order: 1, title: 'F1 title', after: [], creates: [], reads: [], requirements: ['R1', 'R2'],
      criteria: ['C1', 'C2'], rules: [],
    }])
    expect(plan.unsliced).toEqual([])
  })

  test('dependsOn orders the flows; ties go by flow number, F2 before F10', () => {
    expect(order(doc(flow('F10'), flow('F3', { dependsOn: ['F10'] }), flow('F2')))).toEqual(['F2', 'F10', 'F3'])
  })

  test('creator before reader per entity, names compared trimmed and case-blind', () => {
    const value = doc(
      flow('F1', { reads: ['Order '] }),
      flow('F2', { creates: ['order'] }),
      flow('F3', { reads: ['Customer'] }),
    )
    const plan = makeAcceptanceModel(value).slicePlan()
    expect(plan.slices.map(slice => slice.flow)).toEqual(['F2', 'F1', 'F3'])
    expect(plan.slices.find(slice => slice.flow === 'F1')?.after).toEqual(['F2'])
    // an entity nobody creates (a seeded one) adds no edge
    expect(plan.slices.find(slice => slice.flow === 'F3')?.after).toEqual([])
  })

  test('a flow that creates an entity waits for no other creator of it', () => {
    const value = doc(
      flow('F1', { creates: ['Task'], reads: ['Task'] }),
      flow('F2', { creates: ['Task'], reads: ['Task'] }),
      flow('F3', { reads: ['Task'] }),
    )
    const plan = makeAcceptanceModel(value).slicePlan()
    expect(plan.slices.map(slice => slice.flow)).toEqual(['F1', 'F2', 'F3'])
    expect(plan.slices[2].after).toEqual(['F1', 'F2'])
  })

  test('ties go to the earlier main-flow step first; a flow off the main flow comes last', () => {
    const value = doc(
      flow('F1'),
      flow('F2', { step: 3 }),
      flow('F3', { step: 1 }),
      flow('F4', { step: 2, dependsOn: ['F2'] }),
    )
    expect(order(value)).toEqual(['F3', 'F2', 'F4', 'F1'])
  })

  test('cross-flow rules ride the slices whose requirements they verify; app criteria stay unsliced', () => {
    const value = doc(
      flow('F1', { requirements: ['R1'], criteria: [criterion('F1.C1', ['R1'])] }),
      flow('F2', { criteria: [criterion('F2.C1', ['R2'])] }),
      flow('X', { criteria: [criterion('X.C1', ['R2']), criterion('X.C2', ['R9']), criterion('X.C3', ['R1', 'R2'])] }),
      flow('admin', { criteria: [criterion('admin.C1')] }),
    )
    const plan = makeAcceptanceModel(value).slicePlan()
    expect(plan.slices.map(slice => [slice.flow, slice.rules])).toEqual([['F1', ['X.C3']], ['F2', ['X.C1', 'X.C3']]])
    expect(plan.unsliced).toEqual(['X.C2', 'admin.C1'])
  })

  test('area, app and step are carried; after lists build order', () => {
    const value = doc(
      flow('F1', { area: 'user', app: 'web', step: 1, creates: ['Order'] }),
      flow('F2', { area: 'admin', app: 'admin', dependsOn: ['F3'], reads: ['Order'] }),
      flow('F3', { step: 2 }),
    )
    const [first, second, third] = makeAcceptanceModel(value).slicePlan().slices
    expect(first).toMatchObject({ flow: 'F1', order: 1, area: 'user', app: 'web', step: 1 })
    expect(second).toMatchObject({ flow: 'F3', order: 2, step: 2 })
    expect(third).toMatchObject({ flow: 'F2', order: 3, area: 'admin', app: 'admin', after: ['F1', 'F3'] })
  })

  test('flows that create and read each other\'s entities, with no dependsOn, slice without a cycle', () => {
    // A monolith whose entities refer to each other — the common case (master §3.7: creator-before-reader is
    // an ordering preference, never a circle of its own).
    const value = doc(
      flow('F1', { creates: ['Project'], reads: ['Task'] }),
      flow('F2', { creates: ['Task'], reads: ['Project'] }),
    )
    expect(makeAcceptanceModel(value).sliceIssues()).toEqual([])
    const plan = makeAcceptanceModel(value).slicePlan()
    // The inferred edge that agrees with the document order wins; the one closing the circle is dropped.
    expect(plan.slices.map(slice => [slice.flow, slice.after])).toEqual([['F1', []], ['F2', ['F1']]])
  })

  test('an inferred edge never closes a circle through explicit dependsOn', () => {
    const value = doc(
      flow('F1', { dependsOn: ['F2'] }),
      flow('F2', { reads: ['Invoice'] }),
      flow('F3', { creates: ['Invoice'], dependsOn: ['F1'] }),
      flow('F4'),
    )
    expect(makeAcceptanceModel(value).sliceIssues()).toEqual([])
    const plan = makeAcceptanceModel(value).slicePlan()
    expect(plan.slices.map(slice => slice.flow)).toEqual(['F2', 'F1', 'F3', 'F4'])
    // F2 reads what F3 creates, but F3 already waits for F2 (through F1): the soft edge is dropped.
    expect(plan.slices.find(slice => slice.flow === 'F2')?.after).toEqual([])
  })

  test('three flows reading each other in a ring keep every edge that closes no circle', () => {
    const value = doc(
      flow('F1', { creates: ['A'], reads: ['C'] }),
      flow('F2', { creates: ['B'], reads: ['A'] }),
      flow('F3', { creates: ['C'], reads: ['B'] }),
    )
    expect(makeAcceptanceModel(value).sliceIssues()).toEqual([])
    const plan = makeAcceptanceModel(value).slicePlan()
    expect(plan.slices.map(slice => [slice.flow, slice.after])).toEqual([['F1', []], ['F2', ['F1']], ['F3', ['F2']]])
  })

  test('a cycle through explicit dependsOn is a typed validation error', () => {
    const value = doc(
      flow('F1', { dependsOn: ['F2'] }),
      flow('F2', { dependsOn: ['F3'] }),
      flow('F3', { creates: ['Invoice'], dependsOn: ['F1'] }),
      flow('F4', { reads: ['Invoice'] }),
    )
    expect(makeAcceptanceModel(value).sliceIssues()).toEqual([{ kind: 'cycle', flows: ['F1', 'F2', 'F3'] }])
    let thrown: unknown
    try {
      makeAcceptanceModel(value).slicePlan()
    } catch (error) {
      thrown = error
    }
    expect(thrown).toBeInstanceOf(AcceptanceSlicesInvalid)
    expect((thrown as AcceptanceSlicesInvalid).issues).toEqual([{ kind: 'cycle', flows: ['F1', 'F2', 'F3'] }])
    expect((thrown as AcceptanceSlicesInvalid).message).toContain('cycle F1,F2,F3')
  })

  test('a flow waiting for itself is a cycle; a dangling dependsOn is an issue', () => {
    expect(makeAcceptanceModel(doc(flow('F1', { dependsOn: ['F1'] }))).sliceIssues()).toEqual([{ kind: 'cycle', flows: ['F1'] }])
    expect(makeAcceptanceModel(doc(flow('F1', { dependsOn: ['F7', 'X'] }))).sliceIssues()).toEqual([
      { kind: 'dangling', flows: ['F1'], missing: 'F7' },
      { kind: 'dangling', flows: ['F1'], missing: 'X' },
    ])
    expect(() => makeAcceptanceModel(doc(flow('F1', { dependsOn: ['F7'] }))).slicePlan()).toThrow(AcceptanceSlicesInvalid)
  })

  test('two separate circles are two issues, in build-order key order', () => {
    const value = doc(
      flow('F4', { dependsOn: ['F5'] }), flow('F5', { dependsOn: ['F4'] }),
      flow('F1', { dependsOn: ['F2'] }), flow('F2', { dependsOn: ['F1'] }),
    )
    expect(makeAcceptanceModel(value).sliceIssues()).toEqual([{ kind: 'cycle', flows: ['F1', 'F2'] }, { kind: 'cycle', flows: ['F4', 'F5'] }])
  })

  test('a valid document has no issues; the error survives marshalling as its type', () => {
    expect(makeAcceptanceModel(doc(flow('F1'), flow('F2', { dependsOn: ['F1'] }))).sliceIssues()).toEqual([])
    const error = new AcceptanceSlicesInvalid([{ kind: 'cycle', flows: ['F1'] }])
    const rebuilt = AcceptanceSlicesInvalid.ensure(new Error(error.marshal().message))
    expect(rebuilt).toBeInstanceOf(AcceptanceSlicesInvalid)
    expect((rebuilt as AcceptanceSlicesInvalid).issues).toEqual([])
  })

  test('the stored schema accepts a flow step', () => {
    const validate = new Ajv({ strict: false }).compile(AcceptanceDocumentSchema)
    expect(validate(doc(flow('F1', { step: 2 })))).toBe(true)
    expect(validate(doc(flow('F1', { step: 0 })))).toBe(false)
  })
})

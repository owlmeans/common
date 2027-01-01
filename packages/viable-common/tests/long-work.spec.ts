import { describe, expect, it } from 'bun:test'

import { workcardLongWorkHelper, type WorkcardCapabilityNeed, type WorkcardDesign } from '../src/index.js'

const need = (over: Partial<WorkcardCapabilityNeed> = {}): WorkcardCapabilityNeed =>
  ({ key: 'read-letter', kind: 'model', quote: 'an AI reads the letter', purpose: 'read the letter', side: 'backend', hops: ['F1#1'], ...over })

const step = (over: Record<string, unknown> = {}) => ({ text: 'x', actor: 'person', criteria: [], ...over })

const design = (steps: Array<Record<string, unknown>>, needs = [need()], grants: unknown[] = [], unit?: string): WorkcardDesign => ({
  flow: { version: 1, flows: [{ id: 'F1', ...(unit != null ? { unit } : {}), steps }] },
  api: [{ endpoints: [{ alias: 'api:letter:get', method: 'GET', path: '/api/letters/:id' }, { alias: 'api:letter:create', method: 'POST', path: '/api/letters' }] }],
  capabilities: { needs, grants },
}) as unknown as WorkcardDesign

const idsOf = (made: WorkcardDesign): string[] => workcardLongWorkHelper.requestStepsOf(made).map(each => each.id)

describe('the work a model does inside a request', () => {
  it('names the step whose own request asks the model, by its call or its alias', () => {
    expect(idsOf(design([step({ endpoint: 'POST /api/letters' }), step({ endpoint: 'GET /api/letters/:id' })]))).toEqual(['F1#1'])
    expect(idsOf(design([step({ endpoint: 'api:letter:create' })]))).toEqual(['F1#1'])
  })

  it('names nothing where a job does the work: the worker step right after the one that starts it, or the worker\'s own', () => {
    const steps = [step({ endpoint: 'POST /api/letters' }), step({ actor: 'worker', endpoint: 'job:read-letter' }), step({ endpoint: 'GET /api/letters/:id' })]
    expect(idsOf(design(steps, [need({ hops: ['F1#1', 'F1#2'] })]))).toEqual([])
    expect(idsOf(design(steps, [need({ hops: ['F1#2'] })]))).toEqual([])
  })

  it('leaves the reading of a result, a step of no endpoint, another kind of need and one nothing provides', () => {
    expect(idsOf(design([step({ endpoint: 'GET /api/letters/:id' })]))).toEqual([])
    expect(idsOf(design([step({ endpoint: 'api:letter:get' })]))).toEqual([])
    expect(idsOf(design([step({ screen: 'Letters' })]))).toEqual([])
    expect(idsOf(design([step({ endpoint: 'POST /api/letters' })], [need({ kind: 'files' })]))).toEqual([])
    expect(idsOf(design([step({ endpoint: 'POST /api/letters' })], [need()], [{ need: 'read-letter', source: 'stack', packages: [], status: 'blocked' }]))).toEqual([])
  })

  it('reads a combined design by the card of each flow', () => {
    const steps = [step({ endpoint: 'POST /api/letters' })]
    expect(idsOf(design(steps, [need({ hops: ['US-1.F1#1'] })], [], 'US-1'))).toEqual(['US-1.F1#1'])
    expect(idsOf(design(steps, [need({ hops: ['US-2.F1#1'] })], [], 'US-1'))).toEqual([])
    expect(idsOf(design(steps, [need({ units: ['US-2'] })], [], 'US-1'))).toEqual([])
  })

  it('names a model need no step is named for, once the design has flows', () => {
    expect(workcardLongWorkHelper.unplacedNeedsOf(design([step()], [need({ hops: undefined }), need({ key: 'b', kind: 'files', hops: [] })])).map(each => each.key)).toEqual(['read-letter'])
    expect(workcardLongWorkHelper.unplacedNeedsOf(design([], [need({ hops: [] })]))).toEqual([])
    expect(workcardLongWorkHelper.requestStepsOf(null)).toEqual([])
  })
})

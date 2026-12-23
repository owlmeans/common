import { describe, expect, test } from 'bun:test'
import Ajv from 'ajv'
import {
  ViableBugfixFieldsSchema, ViableFeatureFieldsSchema, ViableImprovementFieldsSchema, ViableProjectFieldsSchema,
  ViableSpecCardFieldsSchema, ViableTaskFieldsSchema, ViableWorkcardFieldsSchema, workVerificationHelper,
} from '../src/planning/index.js'
import { CreationMode, creationModeHelper } from '../src/creation/index.js'
import type { AcceptanceDocument } from '../src/acceptance/types.js'
import type { CardGapsDocument } from '../src/gaps/types.js'

const acceptance: AcceptanceDocument = {
  version: 1,
  flows: [
    {
      id: 'F1', title: 'Sign up', narrative: 'A visitor signs up', requirements: [],
      criteria: [
        { id: 'F1.C1', statement: 'a', kind: 'ui', requirements: [], verify: ['e2e'], status: 'passing' },
        { id: 'F1.C2', statement: 'b', kind: 'api', requirements: [], verify: ['unit'], status: 'failing' },
        { id: 'F1.C3', statement: 'c', kind: 'rule', requirements: [], verify: ['unit'], status: 'waived' },
      ],
    },
    {
      id: 'F2', title: 'Sign in', narrative: 'A member signs in', requirements: [],
      criteria: [
        { id: 'F2.C1', statement: 'd', kind: 'ui', requirements: [], verify: ['e2e'], status: 'unverified' },
      ],
    },
  ],
}

const gaps: CardGapsDocument = {
  version: 1,
  gaps: [
    { id: 'G1', kind: 'failing-test', evidence: [], status: 'open' },
    { id: 'G2', kind: 'conflict', evidence: [], status: 'fixed' },
    { id: 'G3', kind: 'stall', evidence: [], status: 'waived' },
    { id: 'G4', kind: 'decision-needed', evidence: [], status: 'open', by: 'person' },
  ],
}

describe('viable-common — a work card\'s verification counters', () => {
  test('tallyOf counts every flow\'s criteria, the met ones and the open gaps', () => {
    expect(workVerificationHelper.tallyOf(acceptance, gaps)).toEqual({ criteria: 4, passing: 2, gaps: 2 })
  })

  test('tallyOf leaves out a criterion induced from a person\'s gap: the gap counts, never its temporary criterion', () => {
    const induced: AcceptanceDocument = {
      ...acceptance,
      flows: [{ ...acceptance.flows[0]!, criteria: [
        ...acceptance.flows[0]!.criteria,
        { id: 'F1.G4', statement: 'e', kind: 'ui', requirements: [], verify: ['e2e'], status: 'passing', origin: 'restore', gap: 'G4' },
        { id: 'F1.G5', statement: 'f', kind: 'ui', requirements: [], verify: ['e2e'], status: 'failing', origin: 'restore', gap: 'G5' },
      ] }, acceptance.flows[1]!],
    }
    expect(workVerificationHelper.tallyOf(induced, gaps)).toEqual({ criteria: 4, passing: 2, gaps: 2 })
  })

  test('tallyOf counts nothing for absent documents', () => {
    expect(workVerificationHelper.tallyOf(null, undefined)).toEqual({ criteria: 0, passing: 0, gaps: 0 })
    expect(workVerificationHelper.tallyOf(acceptance)).toEqual({ criteria: 4, passing: 2, gaps: 0 })
  })

  test('the questions that wait are counted, and only when there are any', () => {
    const asked: CardGapsDocument = {
      ...gaps,
      gaps: gaps.gaps.map(gap => gap.id !== 'G1' ? gap : {
        ...gap, proposal: {
          id: 'P1.G1', kind: 'waive', change: 'Waive it', reason: 'r',
          question: { id: 'q1', text: 'Waive?', options: [{ value: 'waive', label: 'Waive' }], askedAt: '2026-12-19T00:00:00.000Z' },
        },
      }),
    }
    const tally = workVerificationHelper.tallyOf(acceptance, asked)
    expect(tally).toEqual({ criteria: 4, passing: 2, gaps: 2, questions: 1 })
    expect(workVerificationHelper.recordedTallyOf({ fields: { tally } })).toEqual(tally)
    expect(workVerificationHelper.recordedTallyOf({ fields: { tally: { ...tally, questions: 9 } } })?.questions).toBe(2)
    const valid = new Ajv().compile(ViableWorkcardFieldsSchema)
    expect(valid({ area: 'user', primary: false, tally })).toBe(true)
  })

  test('recordedTallyOf reads only a whole tally of non-negative integers', () => {
    expect(workVerificationHelper.recordedTallyOf({ fields: { tally: { criteria: 5, passing: 3, gaps: 1 } } }))
      .toEqual({ criteria: 5, passing: 3, gaps: 1 })
    expect(workVerificationHelper.recordedTallyOf({ fields: { tally: { criteria: 2, passing: 4, gaps: 0 } } }))
      .toEqual({ criteria: 2, passing: 2, gaps: 0 })
    expect(workVerificationHelper.recordedTallyOf({ fields: {} })).toBeUndefined()
    expect(workVerificationHelper.recordedTallyOf({ fields: { tally: null } })).toBeUndefined()
    expect(workVerificationHelper.recordedTallyOf({ fields: { tally: { criteria: 1, passing: 1 } } })).toBeUndefined()
    expect(workVerificationHelper.recordedTallyOf({ fields: { tally: { criteria: -1, passing: 0, gaps: 0 } } })).toBeUndefined()
    expect(workVerificationHelper.recordedTallyOf({ fields: { tally: { criteria: 1.5, passing: 0, gaps: 0 } } })).toBeUndefined()
    expect(workVerificationHelper.recordedTallyOf(null)).toBeUndefined()
  })

  test('every work type\'s fields take an optional nullable tally, whole and closed', () => {
    const ajv = new Ajv({ strict: false })
    const schemas = [
      ViableSpecCardFieldsSchema, ViableFeatureFieldsSchema, ViableImprovementFieldsSchema, ViableBugfixFieldsSchema,
      ViableTaskFieldsSchema,
    ]
    for (const schema of schemas) {
      const validate = ajv.compile(schema)
      expect(validate({})).toBe(true)
      expect(validate({ tally: null })).toBe(true)
      expect(validate({ tally: { criteria: 3, passing: 1, gaps: 2 } })).toBe(true)
      expect(validate({ tally: { criteria: 3, passing: 1 } })).toBe(false)
      expect(validate({ tally: { criteria: 3, passing: 1, gaps: 0, extra: 1 } })).toBe(false)
      expect(validate({ tally: { criteria: -1, passing: 0, gaps: 0 } })).toBe(false)
    }
    const story = ajv.compile(ViableWorkcardFieldsSchema)
    expect(story({ area: 'user', primary: false, tally: { criteria: 0, passing: 0, gaps: 0 } })).toBe(true)
  })
})

describe('viable-common — the project\'s creation mode', () => {
  test('the project fields take the person\'s mode, optional and nullable', () => {
    const validate = new Ajv({ strict: false }).compile(ViableProjectFieldsSchema)
    expect(validate({ creationMode: CreationMode.Stories })).toBe(true)
    expect(validate({ creationMode: CreationMode.Monolith })).toBe(true)
    expect(validate({ creationMode: null })).toBe(true)
    expect(validate({})).toBe(true)
    expect(validate({ creationMode: 'cards' })).toBe(false)
  })

  test('the mode in force reads the stored field', () => {
    expect(creationModeHelper.inForce(CreationMode.Monolith)).toBe(CreationMode.Monolith)
    expect(creationModeHelper.inForce(null)).toBe(CreationMode.Stories)
  })
})

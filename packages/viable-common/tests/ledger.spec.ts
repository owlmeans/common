import { describe, expect, test } from 'bun:test'
import Ajv from 'ajv'
import type { AcceptanceCriterion, AcceptanceDocument } from '../src/acceptance/types.js'
import { RequirementKind, RequirementSource } from '../src/ba/consts.js'
import { ledgerHelper } from '../src/ba/ledger.js'
import { REQUIREMENT_LEDGER_VERSION } from '../src/ba/ledger/consts.js'
import { RequirementDecisionSchema, RequirementLedgerSchema } from '../src/ba/ledger/schemas.js'
import type { LedgerCardSource, LedgerSource, RequirementDecision } from '../src/ba/ledger/types.js'
import { RequirementsDocumentSchema, StatedRequirementSchema } from '../src/ba/schemas.js'
import type { RequirementsDocument, StatedRequirement } from '../src/ba/types.js'
import type { TestReportDocument } from '../src/reports/types.js'
import * as barrel from '../src/index.js'

const AT = '2026-12-01T10:00:00.000Z'

const item = (id: string, kind: RequirementKind, stories?: string[]): StatedRequirement => ({
  id, quote: `quote ${id}`, statement: `statement ${id}`, kind, parts: {},
  source: id.startsWith('S') ? RequirementSource.UserStory : RequirementSource.Prompt, ...stories != null ? { stories } : {},
})

const criterion = (id: string, requirements: string[], patch: Partial<AcceptanceCriterion> = {}): AcceptanceCriterion => ({
  id, statement: `criterion ${id}`, kind: 'ui', requirements, verify: ['unit'], status: 'unverified', ...patch,
})

const acceptance = (flows: AcceptanceDocument['flows']): AcceptanceDocument => ({ version: 1, flows })

const decision = (id: string, kind: RequirementDecision['kind'], by: RequirementDecision['by'] = 'person', reason = 'out of scope'): RequirementDecision =>
  ({ id, kind, reason, by, at: AT })

const report = (results: Array<[string, 'passed' | 'failed' | 'skipped']>): TestReportDocument => ({
  version: 1,
  methods: [{
    method: 'unit', runId: 'run-1', at: AT, status: 'failed', passed: 0, failed: 0, skipped: 0,
    criteria: results.map(([id, status]) => ({ criterion: id, status, tests: [`tests/unit/x.test.ts > ${id}`] })),
  }],
})

/**
 * A project of two story cards and one monolithic spec: R1–R3 placed by story codes, R4 a platform
 * requirement, R5 nowhere, R6 not planned by the person, R7 an analyst's proposal only, S1 a story's own.
 */
const source = (patch: { a?: Partial<LedgerCardSource>, b?: Partial<LedgerCardSource>, m?: Partial<LedgerCardSource> } = {}): LedgerSource => ({
  requirements: {
    version: 1,
    items: [
      item('R1', RequirementKind.UserStory, ['US-AAAAA']),
      item('R2', RequirementKind.Rule, ['US-AAAAA', 'US-BBBBB']),
      item('R3', RequirementKind.UserStory, ['US-BBBBB']),
      item('R4', RequirementKind.Platform),
      item('R5', RequirementKind.UserStory),
      item('R6', RequirementKind.UserStory),
      item('R7', RequirementKind.Rule),
      item('R8', RequirementKind.UserStory),
    ],
    decisions: [decision('R6', 'not-planned'), decision('R7', 'waived', 'analyst')],
  },
  cards: [
    {
      card: 'US-AAAAA',
      requirements: { version: 1, items: [item('R1', RequirementKind.UserStory), item('S1', RequirementKind.UserStory)] },
      acceptance: acceptance([{ id: 'F1', title: 'A', narrative: 'a', requirements: ['R1', 'R2', 'S1'], criteria: [
        criterion('C1', ['R1']), criterion('C2', ['R2']), criterion('C3', ['S1']),
      ] }]),
      flow: { flows: [{ id: 'F1', steps: [{ text: 'opens', actor: 'person', screen: 'user.orders', criteria: ['C1', 'C2'] }] }] },
      designRefs: ['C3'],
      report: report([['C1', 'passed'], ['C2', 'passed'], ['C3', 'passed']]),
      ...patch.a,
    },
    {
      card: 'US-BBBBB',
      acceptance: acceptance([{ id: 'F1', title: 'B', narrative: 'b', requirements: ['R3'], criteria: [criterion('C1', ['R3'])] }]),
      flow: { flows: [{ id: 'F1', steps: [{ text: 'pays', actor: 'person', criteria: [] }] }] },
      gaps: [{ id: 'G1', criterion: 'C1', kind: 'capability', evidence: [], status: 'open' }],
      ...patch.b,
    },
    {
      card: 'SPEC-MMMMM',
      monolith: true,
      acceptance: acceptance([
        { id: 'F1', title: 'M', narrative: 'm', requirements: ['R8'], criteria: [criterion('F1.C1', ['R8'])] },
        { id: 'X', title: 'Rules', narrative: 'r', requirements: [], criteria: [criterion('X.C1', ['R2'])] },
      ]),
      designRefs: ['F1.C1', 'X.C1'],
      ...patch.m,
    },
  ],
})

describe('viable-common - requirement ledger', () => {
  test('derive: one row per requirement, a card\'s own requirement under its card, every criterion once', () => {
    const ledger = ledgerHelper.derive(source())
    expect(ledger.version).toBe(REQUIREMENT_LEDGER_VERSION)
    expect(ledger.rows.map(row => [row.requirement, row.card ?? null])).toEqual([
      ['R1', null], ['R2', null], ['R3', null], ['R4', null], ['R5', null], ['R6', null], ['R7', null], ['R8', null], ['S1', 'US-AAAAA'],
    ])
    expect(ledger.criteria.map(item => item.ref)).toEqual([
      'US-AAAAA/C1', 'US-AAAAA/C2', 'US-AAAAA/C3', 'US-BBBBB/C1', 'SPEC-MMMMM/F1.C1', 'SPEC-MMMMM/X.C1',
    ])
    expect(new Ajv({ allErrors: true, strict: false }).compile(RequirementLedgerSchema)(ledger)).toBe(true)
  })

  test('an open gap naming the requirement alone keeps it from reading verified, though every criterion passes', () => {
    const gapped = ledgerHelper.derive(source({ a: { gaps: [{ id: 'G7', requirement: 'R1', kind: 'capability', evidence: [], status: 'open' }] } }))
    const row = gapped.rows.find(one => one.requirement === 'R1')!
    expect(gapped.criteria.find(item => item.ref === 'US-AAAAA/C1')?.status).toBe('passing')
    expect(row).toMatchObject({ status: 'gap', gaps: ['US-AAAAA/G7'] })
    expect(ledgerHelper.summary(gapped).gaps).toBe(2)
    // Fixed, it reads verified again.
    const fixed = ledgerHelper.derive(source({ a: { gaps: [{ id: 'G7', requirement: 'R1', kind: 'capability', evidence: [], status: 'fixed' }] } }))
    expect(fixed.rows.find(one => one.requirement === 'R1')?.status).toBe('verified')
  })

  test('placements: story codes, the monolith\'s flows and rules, the platform by itself, extra placements', () => {
    const rows = new Map(ledgerHelper.derive({ ...source(), placements: [{ requirement: 'R5', kind: 'sub-spec', ref: 'shop', card: 'SPEC-MMMMM' }] })
      .rows.map(row => [row.requirement, row]))
    expect(rows.get('R1')!.placements).toEqual([{ kind: 'story', ref: 'US-AAAAA', card: 'US-AAAAA' }])
    expect(rows.get('R2')!.placements).toEqual([
      { kind: 'story', ref: 'US-AAAAA', card: 'US-AAAAA' }, { kind: 'story', ref: 'US-BBBBB', card: 'US-BBBBB' },
      { kind: 'rule', ref: 'X', card: 'SPEC-MMMMM' },
    ])
    expect(rows.get('R4')!.placements).toEqual([{ kind: 'platform', ref: 'R4' }])
    expect(rows.get('R8')!.placements).toEqual([{ kind: 'flow', ref: 'F1', card: 'SPEC-MMMMM' }])
    expect(rows.get('R5')!.placements).toEqual([{ kind: 'sub-spec', ref: 'shop', card: 'SPEC-MMMMM' }])
    expect(rows.get('S1')!.placements).toEqual([{ kind: 'story', ref: 'US-AAAAA', card: 'US-AAAAA' }])
  })

  test('criteria: design refs from the flow contract and designRefs, tests from the report, open gaps, status recomputed', () => {
    const criteria = new Map(ledgerHelper.derive(source()).criteria.map(item => [item.ref, item]))
    expect(criteria.get('US-AAAAA/C1')).toMatchObject({ design: true, tests: ['tests/unit/x.test.ts > C1'], status: 'passing', gaps: [] })
    expect(criteria.get('US-AAAAA/C3')).toMatchObject({ design: true, status: 'passing' })
    expect(criteria.get('US-BBBBB/C1')).toMatchObject({ design: false, status: 'blocked', gaps: ['G1'] })
    expect(criteria.get('SPEC-MMMMM/F1.C1')).toMatchObject({ design: true, tests: [], status: 'unverified' })
  })

  test('row statuses, from decided to open', () => {
    const rows = new Map(ledgerHelper.derive(source()).rows.map(row => [row.requirement, row]))
    expect(rows.get('R1')).toMatchObject({ status: 'verified', criteria: ['US-AAAAA/C1'], design: true, tests: ['tests/unit/x.test.ts > C1'] })
    expect(rows.get('R2')).toMatchObject({ status: 'designed', criteria: ['US-AAAAA/C2', 'SPEC-MMMMM/X.C1'] })
    expect(rows.get('R3')).toMatchObject({ status: 'gap', gaps: ['US-BBBBB/G1'], design: false })
    expect(rows.get('R4')!.status).toBe('placed')
    expect(rows.get('R5')!.status).toBe('open')
    expect(rows.get('R6')).toMatchObject({ status: 'not-planned', decision: { kind: 'not-planned', by: 'person' } })
    expect(rows.get('R7')).toMatchObject({ status: 'open', decision: { by: 'analyst' } })
    expect(rows.get('R8')!.status).toBe('designed')
    expect(rows.get('S1')!.status).toBe('verified')
    const failed = ledgerHelper.derive(source({ a: { report: report([['C1', 'failed']]) } }))
    expect(failed.rows.find(row => row.requirement === 'R1')!.status).toBe('designed')
    const undesigned = ledgerHelper.derive(source({ a: { flow: undefined, designRefs: [], report: undefined } }))
    expect(undesigned.rows.find(row => row.requirement === 'R1')!.status).toBe('specified')
  })

  test('G1 approval: story and rule requirements placed or decided by the person with a reason, or withdrawn', () => {
    const ledger = ledgerHelper.derive(source())
    expect(ledgerHelper.approval(ledger)).toEqual({ gate: 'G1', ok: false, open: [
      { problem: 'unplaced', requirement: 'R5' }, { problem: 'unplaced', requirement: 'R7' },
    ] })
    const decided = source()
    decided.requirements = {
      ...decided.requirements,
      decisions: [decision('R6', 'not-planned'), decision('R5', 'withdrawn', 'person', ''), decision('R7', 'waived')],
    }
    expect(ledgerHelper.approval(ledgerHelper.derive(decided))).toEqual({ gate: 'G1', ok: true, open: [] })
    const reasonless = source()
    reasonless.requirements = { ...reasonless.requirements, decisions: [decision('R5', 'not-planned', 'person', '  '), decision('R7', 'waived')] }
    expect(ledgerHelper.approval(ledgerHelper.derive(reasonless)).open).toEqual([
      { problem: 'unplaced', requirement: 'R5' }, { problem: 'unplaced', requirement: 'R6' },
    ])
  })

  test('G1: a person\'s decision survives a later analyst decision, on the project and on a card', () => {
    const later = source()
    later.requirements = {
      ...later.requirements,
      decisions: [decision('R6', 'not-planned'), decision('R5', 'not-planned', 'person', 'out of scope for v1'), decision('R5', 'not-planned', 'analyst', 'proposed: no exporter'), decision('R7', 'waived')],
    }
    const ledger = ledgerHelper.derive(later)
    expect(ledger.rows.find(row => row.requirement === 'R5')!.decision).toMatchObject({ by: 'person', reason: 'out of scope for v1' })
    expect(ledgerHelper.approval(ledger)).toEqual({ gate: 'G1', ok: true, open: [] })
    // A later decision of the person still replaces the earlier one.
    const changed = source()
    changed.requirements = {
      ...changed.requirements,
      decisions: [decision('R5', 'not-planned', 'person', 'first'), decision('R5', 'waived', 'person', 'second'), decision('R7', 'waived')],
    }
    expect(ledgerHelper.derive(changed).rows.find(row => row.requirement === 'R5')!.decision).toMatchObject({ kind: 'waived', reason: 'second' })
    // The same rule on a card's own requirements.
    const card = source({
      a: {
        requirements: {
          version: 1,
          items: [item('R1', RequirementKind.UserStory), item('S1', RequirementKind.UserStory)],
          decisions: [decision('S1', 'waived', 'person', 'kept'), decision('S1', 'not-planned', 'analyst', 'proposal')],
        },
      },
    })
    expect(ledgerHelper.derive(card).rows.find(row => row.requirement === 'S1')!.decision).toMatchObject({ by: 'person', reason: 'kept' })
  })

  test('mergeDecisions: one decision per id, the person\'s never replaced by an analyst\'s, ordered by id', () => {
    const merged = ledgerHelper.mergeDecisions(
      [decision('R10', 'waived', 'analyst', 'a'), decision('R2', 'not-planned', 'person', 'kept')],
      undefined,
      [decision('R2', 'waived', 'analyst', 'proposal'), decision('R10', 'not-planned', 'person', 'decided'), decision('R1', 'withdrawn', 'analyst', '')],
    )
    expect(merged.map(item => [item.id, item.by, item.reason])).toEqual([
      ['R1', 'analyst', ''], ['R2', 'person', 'kept'], ['R10', 'person', 'decided'],
    ])
  })

  test('G2 design: every criterion cited, every placed requirement named by a criterion — per card or all', () => {
    const ledger = ledgerHelper.derive(source())
    expect(ledgerHelper.design(ledger, 'US-AAAAA')).toEqual({ gate: 'G2', ok: true, open: [] })
    expect(ledgerHelper.design(ledger, 'US-BBBBB')).toEqual({ gate: 'G2', ok: false, open: [
      { problem: 'no-design', criterion: 'US-BBBBB/C1', card: 'US-BBBBB' },
      { problem: 'no-criterion', requirement: 'R2', card: 'US-BBBBB' },
    ] })
    expect(ledgerHelper.design(ledger).open).toEqual([
      { problem: 'no-design', criterion: 'US-BBBBB/C1', card: 'US-BBBBB' },
      { problem: 'no-criterion', requirement: 'R2', card: 'US-BBBBB' },
    ])
  })

  test('G3 completion: every criterion passing or waived, or covered by an open gap', () => {
    const ledger = ledgerHelper.derive(source())
    expect(ledgerHelper.completion(ledger, 'US-AAAAA')).toEqual({ gate: 'G3', ok: true, open: [] })
    expect(ledgerHelper.completion(ledger, 'US-BBBBB')).toEqual({ gate: 'G3', ok: true, open: [] })
    expect(ledgerHelper.completion(ledger, 'SPEC-MMMMM')).toEqual({ gate: 'G3', ok: false, open: [
      { problem: 'unmet', criterion: 'SPEC-MMMMM/F1.C1', card: 'SPEC-MMMMM' },
      { problem: 'unmet', criterion: 'SPEC-MMMMM/X.C1', card: 'SPEC-MMMMM' },
    ] })
    expect(ledgerHelper.completion(ledger).ok).toBe(false)
  })

  test('summary: the counts partition every stated requirement', () => {
    const summary = ledgerHelper.summary(ledgerHelper.derive(source()))
    expect(summary).toEqual({ stated: 9, delivered: 2, inProgress: 2, open: 2, gaps: 1, notPlanned: 1, waived: 0, withdrawn: 0, platform: 1 })
    const { stated, ...parts } = summary
    expect(Object.values(parts).reduce((a, b) => a + b, 0)).toBe(stated)
  })

  test('pure: the same source gives the same ledger, and nothing in it is mutated', () => {
    const input = source()
    const frozen = JSON.stringify(input)
    expect(ledgerHelper.derive(input)).toEqual(ledgerHelper.derive(source()))
    expect(JSON.stringify(input)).toBe(frozen)
  })

  test('exported through the barrel', () => {
    expect(barrel.ledgerHelper).toBe(ledgerHelper)
    expect(barrel.REQUIREMENT_LEDGER_VERSION).toBe(1)
  })
})

describe('viable-common - requirements shapes, decisions and alsoQuoted', () => {
  const ajv = new Ajv({ allErrors: true, strict: false })
  const document = ajv.compile(RequirementsDocumentSchema)

  test('a document written before them validates as it did; both are optional and nullable', () => {
    const before: RequirementsDocument = { version: 1, items: [item('R1', RequirementKind.UserStory)] }
    expect(document(before)).toBe(true)
    expect(document({ ...before, decisions: null, items: [{ ...before.items[0], alsoQuoted: null }] })).toBe(true)
    expect(document({ ...before, decisions: [decision('R1', 'waived')], items: [{ ...before.items[0], alsoQuoted: ['said again'] }] }))
      .toBe(true)
    expect(ajv.compile(StatedRequirementSchema)({ ...before.items[0], alsoQuoted: ['x'] })).toBe(true)
  })

  test('a decision: every key, a known kind and author, a requirement id', () => {
    const valid = ajv.compile(RequirementDecisionSchema)
    expect(valid(decision('R1', 'withdrawn'))).toBe(true)
    expect(valid({ ...decision('R1', 'withdrawn'), kind: 'dropped' })).toBe(false)
    expect(valid({ ...decision('R1', 'withdrawn'), by: 'engine' })).toBe(false)
    expect(valid({ ...decision('R1', 'withdrawn'), id: 'US-1' })).toBe(false)
    const { reason: _reason, ...noReason } = decision('R1', 'withdrawn')
    expect(valid(noReason)).toBe(false)
  })
})

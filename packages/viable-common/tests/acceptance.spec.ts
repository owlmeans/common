import { describe, expect, test } from 'bun:test'
import Ajv from 'ajv'
import {
  ACCEPTANCE_CRITERION_ID_PATTERN, ACCEPTANCE_CROSS_FLOW, ACCEPTANCE_FLOW_ID_PATTERN, ACCEPTANCE_STORY_FLOW, ACCEPTANCE_VERSION,
} from '../src/acceptance/consts.js'
import { AcceptanceDocumentSchema } from '../src/acceptance/schemas.js'
import { criterionStatusHelper } from '../src/acceptance/status.js'
import type { AcceptanceCriterion, AcceptanceDocument, CriterionEvidence } from '../src/acceptance/types.js'
import type { Gap } from '../src/gaps/types.js'
import * as barrel from '../src/index.js'

const criterion = (patch: Partial<AcceptanceCriterion> = {}): AcceptanceCriterion => ({
  id: 'C1', statement: 'A buyer sees their orders', kind: 'ui', requirements: ['R1'], verify: ['unit', 'e2e'],
  status: 'unverified', ...patch,
})

const evidence = (method: CriterionEvidence['method'], verdict: CriterionEvidence['verdict'], at: string): CriterionEvidence => ({
  kind: 'test', ref: `tests/${method}/orders.test.ts > lists`, runId: `run-${at}`, method, verdict, at,
})

const gap = (patch: Partial<Gap> = {}): Gap => ({ id: 'G1', criterion: 'C1', kind: 'conflict', evidence: [], status: 'open', ...patch })

const T1 = '2026-12-01T10:00:00.000Z'
const T2 = '2026-12-01T11:00:00.000Z'

describe('viable-common - criterion status', () => {
  const { compute } = criterionStatusHelper

  test('nothing ran: unverified', () => {
    expect(compute(criterion(), [], [])).toBe('unverified')
  })

  test('every required method passed at its latest: passing; one missing: unverified', () => {
    expect(compute(criterion(), [evidence('unit', 'pass', T1), evidence('e2e', 'pass', T1)], [])).toBe('passing')
    expect(compute(criterion(), [evidence('unit', 'pass', T1)], [])).toBe('unverified')
    expect(compute(criterion({ verify: [] }), [evidence('exploration', 'pass', T1)], [])).toBe('passing')
  })

  test('the latest evidence of a method decides; a tie goes to the later entry', () => {
    expect(compute(criterion(), [evidence('unit', 'fail', T1), evidence('unit', 'pass', T2), evidence('e2e', 'pass', T1)], []))
      .toBe('passing')
    expect(compute(criterion(), [evidence('unit', 'pass', T2), evidence('unit', 'fail', T1), evidence('e2e', 'pass', T1)], []))
      .toBe('passing')
    expect(compute(criterion(), [evidence('unit', 'pass', T1), evidence('unit', 'fail', T1), evidence('e2e', 'pass', T1)], []))
      .toBe('failing')
    // A method outside `verify` that failed last still fails the criterion.
    expect(compute(criterion(), [evidence('unit', 'pass', T1), evidence('e2e', 'pass', T1), evidence('exploration', 'fail', T2)], []))
      .toBe('failing')
  })

  test('a passed check in the running app proves a criterion of any method, with no test of its own', () => {
    expect(compute(criterion(), [evidence('exploration', 'pass', T1)], [])).toBe('passing')
    expect(compute(criterion({ verify: ['manual'] }), [evidence('exploration', 'pass', T1)], [])).toBe('passing')
    expect(compute(criterion(), [evidence('unit', 'pass', T1), evidence('exploration', 'pass', T1)], [])).toBe('passing')
    // Its latest check decides: an earlier failed one is forgotten, a later failed one is not.
    expect(compute(criterion(), [evidence('exploration', 'fail', T1), evidence('exploration', 'pass', T2)], [])).toBe('passing')
    expect(compute(criterion(), [evidence('exploration', 'pass', T1), evidence('exploration', 'fail', T2)], [])).toBe('failing')
  })

  test('a passed check never hides a test that fails, nor an open gap', () => {
    expect(compute(criterion(), [evidence('exploration', 'pass', T1), evidence('e2e', 'fail', T2)], [])).toBe('failing')
    expect(compute(criterion(), [evidence('e2e', 'fail', T1), evidence('exploration', 'pass', T2)], [])).toBe('failing')
    expect(compute(criterion(), [evidence('exploration', 'pass', T1)], [gap({ kind: 'failing-test' })])).toBe('failing')
    expect(compute(criterion(), [evidence('exploration', 'pass', T1)], [gap({ kind: 'decision-needed' })])).toBe('blocked')
  })

  test('a check that could not be made is no pass and no failure, and a later pass settles it', () => {
    expect(compute(criterion(), [evidence('exploration', 'blocked', T1)], [])).toBe('unverified')
    expect(compute(criterion(), [evidence('exploration', 'pass', T1), evidence('exploration', 'blocked', T2)], [])).toBe('unverified')
    // Seen broken and not seen since: that is what is known of it.
    expect(compute(criterion(), [evidence('exploration', 'fail', T1), evidence('exploration', 'blocked', T2)], [])).toBe('failing')
    expect(compute(criterion(), [evidence('exploration', 'blocked', T1), evidence('e2e', 'fail', T1)], [])).toBe('failing')
    expect(compute(criterion(), [evidence('exploration', 'blocked', T1), evidence('exploration', 'pass', T2)], [])).toBe('passing')
    expect(compute(criterion(), [evidence('exploration', 'blocked', T1)], [gap({ status: 'waived' })])).toBe('waived')
  })

  test('the criterion\'s own evidence counts, once', () => {
    const own = [evidence('unit', 'pass', T1)]
    expect(compute(criterion({ evidence: own }), [evidence('e2e', 'pass', T1)], [])).toBe('passing')
    expect(compute(criterion({ evidence: own }), own, [])).toBe('unverified')
  })

  test('open gaps: a failing test fails it, anything else blocks it — whatever the evidence says', () => {
    const passed = [evidence('unit', 'pass', T1), evidence('e2e', 'pass', T1)]
    expect(compute(criterion(), passed, [gap({ kind: 'failing-test' })])).toBe('failing')
    for (const kind of ['conflict', 'capability', 'missing-artifact', 'decision-needed', 'stall'] as const) {
      expect(compute(criterion(), passed, [gap({ kind })])).toBe('blocked')
    }
    expect(compute(criterion(), passed, [gap({ kind: 'failing-test' }), gap({ id: 'G2', kind: 'stall' })])).toBe('blocked')
  })

  test('only the gaps naming this criterion count; fixed ones never do', () => {
    expect(compute(criterion(), [], [gap({ criterion: 'C2' })])).toBe('unverified')
    expect(compute(criterion(), [], [gap({ status: 'fixed' })])).toBe('unverified')
  })

  test('waived: the person\'s decision sticks; a waived gap covers a failure or a missing method', () => {
    expect(compute(criterion({ status: 'waived' }), [evidence('unit', 'fail', T1)], [gap()])).toBe('waived')
    expect(compute(criterion(), [evidence('unit', 'fail', T1)], [gap({ status: 'waived' })])).toBe('waived')
    expect(compute(criterion(), [], [gap({ status: 'waived' })])).toBe('waived')
    expect(compute(criterion(), [evidence('unit', 'pass', T1), evidence('e2e', 'pass', T1)], [gap({ status: 'waived' })]))
      .toBe('passing')
  })

  test('a stored status other than waived is never trusted', () => {
    expect(compute(criterion({ status: 'passing' }), [], [])).toBe('unverified')
    expect(compute(criterion({ status: 'blocked' }), [evidence('unit', 'pass', T1), evidence('e2e', 'pass', T1)], [])).toBe('passing')
  })
})

describe('viable-common - a criterion only a server test can show', () => {
  const { compute } = criterionStatusHelper
  const proof = (verdict: 'pass' | 'fail', at: string) => ({ ...evidence('integration', verdict, at), proof: true as const })

  test('its own test stands for the check in the browser that could not be made, in any order', () => {
    expect(compute(criterion(), [evidence('exploration', 'blocked', T1), proof('pass', T2)], [])).toBe('passing')
    expect(compute(criterion(), [proof('pass', T1), evidence('exploration', 'blocked', T2)], [])).toBe('passing')
  })

  test('a browser test passed after a check nobody could make takes its place; one passed before it does not', () => {
    const of = criterion({ verify: ['integration', 'e2e'] })
    const seen = evidence('exploration', 'pass', '2026-07-01T00:00:00.000Z')
    expect(compute(of, [seen, evidence('exploration', 'blocked', T1), evidence('e2e', 'pass', T2)], [])).toBe('passing')
    expect(compute(of, [seen, evidence('e2e', 'pass', T1), evidence('exploration', 'blocked', T2)], [])).toBe('unverified')
    // It proves what it is asked to prove: a criterion that also needs a server test nobody ran is not met by it alone.
    expect(compute(of, [evidence('exploration', 'blocked', T1), evidence('e2e', 'pass', T2)], [])).toBe('unverified')
    // Seen broken is no check nobody could make, and a test that fails later takes the place of nothing.
    expect(compute(of, [seen, evidence('exploration', 'fail', T1), evidence('e2e', 'pass', T2)], [])).toBe('failing')
    expect(compute(of, [seen, evidence('exploration', 'blocked', T1), evidence('e2e', 'fail', T2)], [])).toBe('failing')
  })

  test('a test of the whole flow does not, nor a check that saw it fail', () => {
    expect(compute(criterion(), [evidence('exploration', 'blocked', T1), evidence('integration', 'pass', T2)], [])).toBe('unverified')
    expect(compute(criterion(), [evidence('exploration', 'fail', T1), proof('pass', T2)], [])).toBe('failing')
  })

  test('it stops standing once its method fails, and an open gap still decides first', () => {
    expect(compute(criterion(), [evidence('exploration', 'blocked', T1), proof('pass', T1), evidence('integration', 'fail', T2)], [])).toBe('failing')
    expect(compute(criterion(), [proof('pass', T1)], [gap({ kind: 'capability' })])).toBe('blocked')
  })
})

describe('viable-common - acceptance document', () => {
  const validate = new Ajv({ allErrors: true, strict: false }).compile(AcceptanceDocumentSchema)

  test('ids: C<n> on a story card; F<n>.C<m>, X.C<m> and <app>.C<m> in a monolithic spec', () => {
    const id = new RegExp(ACCEPTANCE_CRITERION_ID_PATTERN)
    for (const good of ['C1', 'C12', 'F1.C1', 'F12.C3', 'X.C1', 'shop.C2', 'admin.C10']) expect(id.test(good)).toBe(true)
    for (const bad of ['c1', 'C', '1', 'F.C1', 'X.1', 'Shop.C1', 'a.C1', 'F1.C1.C2', 'F1-C1', '']) expect(id.test(bad)).toBe(false)
    const flow = new RegExp(ACCEPTANCE_FLOW_ID_PATTERN)
    for (const good of [ACCEPTANCE_STORY_FLOW, 'F7', ACCEPTANCE_CROSS_FLOW, 'shop']) expect(flow.test(good)).toBe(true)
    for (const bad of ['F1a', 'XX', 'x', 'Shop', 'F', 'my-app']) expect(flow.test(bad)).toBe(false)
  })

  test('a story card\'s document, a monolithic one, and the optional keys as null', () => {
    const story: AcceptanceDocument = {
      version: ACCEPTANCE_VERSION,
      flows: [{
        id: 'F1', title: 'Orders', narrative: 'A buyer opens their orders.', requirements: ['R1'],
        criteria: [criterion({ evidence: [evidence('unit', 'pass', T1), evidence('exploration', 'blocked', T2)], origin: 'analyst', assumption: 'Newest first' })],
      }],
    }
    expect(validate(story)).toBe(true)
    const monolith: AcceptanceDocument = {
      version: ACCEPTANCE_VERSION,
      specificationHash: 'abc',
      flows: [
        { id: 'F1', title: 'Order', narrative: '…', area: 'user', dependsOn: [], creates: ['order'], reads: [], requirements: ['R1'],
          criteria: [criterion({ id: 'F1.C1' })] },
        { id: 'X', title: 'Rules', narrative: '…', requirements: ['R2'], criteria: [criterion({ id: 'X.C1', kind: 'rule' })] },
        { id: 'shop', title: 'Shop', narrative: '…', app: 'shop', requirements: [], criteria: [criterion({ id: 'shop.C1' })] },
      ],
    }
    expect(validate(monolith)).toBe(true)
    expect(validate({ ...story, specificationHash: null, flows: [{ ...story.flows[0], area: null, app: null, dependsOn: null,
      creates: null, reads: null, criteria: [{ ...story.flows[0].criteria[0], evidence: null, origin: null, assumption: null }] }] }))
      .toBe(true)
  })

  test('the wording a person confirmed, kept beside the design\'s: optional, a document without it reads as before', () => {
    const flow = { id: 'F1', title: 'T', narrative: 'N', requirements: ['R1'], criteria: [criterion()] }
    expect(ACCEPTANCE_VERSION).toBe(1)
    expect(validate({ version: 1, flows: [flow] })).toBe(true)
    for (const confirmed of ['A buyer sees their orders', null]) {
      expect(validate({ version: 1, flows: [{ ...flow, criteria: [{ ...criterion(), confirmed }] }] })).toBe(true)
    }
    expect(validate({ version: 1, flows: [{ ...flow, criteria: [{ ...criterion(), confirmed: 3 }] }] })).toBe(false)
  })

  test('refused: a stray key, a bad id, a bad status, a requirement id of another shape, a missing version', () => {
    const flow = { id: 'F1', title: 'T', narrative: 'N', requirements: ['R1'], criteria: [criterion()] }
    expect(validate({ version: 1, flows: [flow], extra: 1 })).toBe(false)
    expect(validate({ version: 1, flows: [{ ...flow, criteria: [criterion({ id: 'c1' })] }] })).toBe(false)
    expect(validate({ version: 1, flows: [{ ...flow, criteria: [{ ...criterion(), status: 'done' }] }] })).toBe(false)
    expect(validate({ version: 1, flows: [{ ...flow, requirements: ['REQ-1'] }] })).toBe(false)
    expect(validate({ flows: [flow] })).toBe(false)
    expect(validate({ version: 1, flows: [{ ...flow, criteria: [criterion({ evidence: [{ kind: 'test', ref: 'x' } as CriterionEvidence] })] }] }))
      .toBe(false)
  })

  test('an induced criterion: its gap\'s own id (G<n>, <flow>.G<n>) and the gap it came from, which only a gap id may name', () => {
    const id = new RegExp(ACCEPTANCE_CRITERION_ID_PATTERN)
    for (const good of ['G3', 'F2.G3', 'X.G1', 'shop.G10']) expect(id.test(good)).toBe(true)
    for (const bad of ['g3', 'G', 'F2.G', 'F2.H3', 'G3.C1']) expect(id.test(bad)).toBe(false)
    const flow = { id: 'F1', title: 'T', narrative: 'N', requirements: [], criteria: [criterion({ id: 'G3', gap: 'G3', origin: 'restore' })] }
    expect(validate({ version: 1, flows: [flow] })).toBe(true)
    expect(validate({ version: 1, flows: [{ ...flow, criteria: [criterion({ id: 'F2.G3', gap: null as unknown as string })] }] })).toBe(true)
    expect(validate({ version: 1, flows: [{ ...flow, criteria: [criterion({ id: 'G3', gap: 'C3' })] }] })).toBe(false)
  })

  test('exported through the barrel', () => {
    expect(barrel.criterionStatusHelper).toBe(criterionStatusHelper)
    expect(barrel.ACCEPTANCE_VERSION).toBe(1)
    expect(barrel.AcceptanceDocumentSchema).toBe(AcceptanceDocumentSchema)
  })
})

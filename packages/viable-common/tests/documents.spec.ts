import { describe, expect, test } from 'bun:test'
import Ajv from 'ajv'
import { ProjectArea } from '../src/areas/consts.js'
import { CREATION_PLAN_VERSION, CreationMode } from '../src/creation/consts.js'
import { CreationPlanSchema } from '../src/creation/schemas.js'
import type { CreationPlan } from '../src/creation/types.js'
import { WORKCARD_DESIGN_VERSION, workcardDesignHelper } from '../src/design/index.js'
import { FlowContractSchema, WorkcardDesignSchema } from '../src/design/index.js'
import type { FlowContract, WorkcardDesign } from '../src/design/index.js'
import { CARD_GAPS_VERSION, GAP_CAUSE_KINDS, GAP_EDITORS, GAP_ID_PATTERN } from '../src/gaps/consts.js'
import { CardGapsDocumentSchema } from '../src/gaps/schemas.js'
import type { CardGapsDocument } from '../src/gaps/types.js'
import { RUN_OUTCOME_VERSION } from '../src/outcome/consts.js'
import { UnavailabilitySchema } from '../src/outcome/schemas.js'
import type { RunOutcome, Unavailability } from '../src/outcome/types.js'
import { ViableSpecCategory } from '../src/planning/consts.js'
import { RUN_REPORT_VERSION, TEST_REPORT_VERSION } from '../src/reports/consts.js'
import { RunReportDocumentSchema, TestReportDocumentSchema } from '../src/reports/schemas.js'
import type { RunReportDocument, TestReportDocument } from '../src/reports/types.js'
import * as barrel from '../src/index.js'

const ajv = new Ajv({ allErrors: true, strict: false })
const AT = '2026-12-01T10:00:00.000Z'

const unavailability: Unavailability = {
  id: 'U1', ref: { kind: 'material-reference', id: 'https://example.test/spec.pdf' }, requirements: ['R3'], members: ['US-AAAAA'],
  evidenceVersion: 'v1', reason: 'not-found', retryWhen: { kind: 'source' }, decidedAt: AT,
}

const usage = { calls: 3, inputTokens: 1200, outputTokens: 300, cachedTokens: 800, ms: 4200 }

describe('viable-common - stored documents of the verification surface', () => {
  test('the categories: eight new values, the existing ones unchanged', () => {
    expect([
      ViableSpecCategory.Acceptance, ViableSpecCategory.Gaps, ViableSpecCategory.TestReport, ViableSpecCategory.RunReport,
      ViableSpecCategory.Attempts, ViableSpecCategory.SubSpec, ViableSpecCategory.Ledger, ViableSpecCategory.CreationPlan,
    ] as string[]).toEqual(['acceptance', 'gaps', 'test-report', 'run-report', 'attempts', 'sub-spec', 'ledger', 'creation-plan'])
    expect(Object.values(ViableSpecCategory).slice(0, 11)).toEqual([
      'specification', 'vision', 'design-system', 'scaffold', 'design', 'requirements', 'plan', 'operations', 'proposals',
      'summary', 'run-design',
    ] as ViableSpecCategory[])
  })

  test('every new shape version is 1', () => {
    expect([CARD_GAPS_VERSION, RUN_OUTCOME_VERSION, TEST_REPORT_VERSION, RUN_REPORT_VERSION, CREATION_PLAN_VERSION, WORKCARD_DESIGN_VERSION])
      .toEqual([1, 1, 1, 1, 1, 1])
  })

  test('gaps: a reported and an engine gap; optional keys nullable; refused strays', () => {
    const validate = ajv.compile(CardGapsDocumentSchema)
    const doc: CardGapsDocument = {
      version: CARD_GAPS_VERSION,
      gaps: [
        { id: 'G1', criterion: 'C1', requirement: 'R1', kind: 'failing-test', status: 'open', by: 'engine',
          evidence: [{ kind: 'test', ref: 'tests/unit/a.test.ts > lists', runId: 'run-1', excerpt: 'Expected: 2' }],
          owner: { slice: 'orders', files: ['sources/api/src/orders.ts'], symbols: ['listOrders'] }, proposedFix: 'Sort by date' },
        { id: 'G2', kind: 'decision-needed', evidence: [{ kind: 'person', ref: 'note' }], status: 'waived', note: 'Later', by: 'person' },
      ],
    }
    expect(validate(doc)).toBe(true)
    expect(validate({ version: 1, gaps: [{ id: 'G3', kind: 'stall', evidence: [], status: 'fixed', criterion: null, requirement: null,
      owner: null, proposedFix: null, note: null, by: null }] })).toBe(true)
    // What produced it: the title and the cause, under a root gap; a cause of another kind or with a stray key is refused.
    const cause = { kind: 'test', text: 'The order of the list is not what the criterion asks for.', ref: 'tests/unit/a.test.ts > lists', root: 'G1' }
    expect(validate({ version: 1, gaps: [{ ...doc.gaps[0], title: 'The list is not sorted', cause }] })).toBe(true)
    expect(validate({ version: 1, gaps: [{ ...doc.gaps[0], title: null, cause: null }] })).toBe(true)
    expect(validate({ version: 1, gaps: [{ ...doc.gaps[0], cause: { kind: 'circle', text: 'Went in a circle.', ref: null, root: null } }] })).toBe(true)
    expect(validate({ version: 1, gaps: [{ ...doc.gaps[0], cause: { ...cause, kind: 'guess' } }] })).toBe(false)
    expect(validate({ version: 1, gaps: [{ ...doc.gaps[0], cause: { ...cause, root: 'C1' } }] })).toBe(false)
    expect(validate({ version: 1, gaps: [{ ...doc.gaps[0], cause: { ...cause, by: 'engine' } }] })).toBe(false)
    expect(validate({ version: 1, gaps: [{ ...doc.gaps[0], cause: { kind: 'test' } }] })).toBe(false)
    expect(validate({ version: 1, gaps: [{ ...doc.gaps[0], cause: { kind: 'test', text: '' } }] })).toBe(false)
    // Who rewrote its words: a person or nobody.
    expect([...GAP_EDITORS]).toEqual(['person'])
    expect(validate({ version: 1, gaps: [{ ...doc.gaps[0], editedBy: 'person' }, { ...doc.gaps[1], editedBy: null }] })).toBe(true)
    expect(validate({ version: 1, gaps: [{ ...doc.gaps[0], editedBy: 'engine' }] })).toBe(false)
    expect([...GAP_CAUSE_KINDS]).toEqual(['finding', 'check', 'test', 'capability', 'design', 'unbuilt', 'outage', 'decision', 'circle'])
    expect(validate({ version: 1, gaps: [{ ...doc.gaps[0], kind: 'bug' }] })).toBe(false)
    expect(validate({ version: 1, gaps: [{ ...doc.gaps[0], id: 'X1' }] })).toBe(false)
    expect(validate({ version: 1, gaps: [{ ...doc.gaps[0], status: 'closed' }] })).toBe(false)
    expect(validate({ version: 1, gaps: [{ ...doc.gaps[0], extra: true }] })).toBe(false)
    expect(new RegExp(GAP_ID_PATTERN).test('G12')).toBe(true)
  })

  test('test report and run report', () => {
    const tests: TestReportDocument = {
      version: TEST_REPORT_VERSION,
      methods: [{ method: 'unit', runId: 'run-1', at: AT, status: 'failed', passed: 3, failed: 1, skipped: 0,
        reportRef: '.viable/tests/run-1/report.json',
        criteria: [{ criterion: 'C1', status: 'failed', tests: ['tests/unit/a.test.ts > lists'], message: 'Expected: 2' }] }],
    }
    expect(ajv.compile(TestReportDocumentSchema)(tests)).toBe(true)
    expect(ajv.compile(TestReportDocumentSchema)({ ...tests, methods: [{ ...tests.methods[0], method: 'smoke' }] })).toBe(false)
    const run: RunReportDocument = {
      version: RUN_REPORT_VERSION, runId: 'run-1', at: AT, gate: 'fail',
      slices: [{ key: 'orders', card: 'US-AAAAA', status: 'gaps', rounds: 2 }, { key: 'pay', status: 'not-built', reason: 'orders' }],
      criteria: [{ criterion: 'C1', card: 'US-AAAAA', from: 'unverified', to: 'failing' }],
      unavailable: [unavailability], built: { files: ['sources/api/src/orders.ts'], pieces: ['api:orders'] }, removed: [],
      usage: { ...usage, costUsd: 0.12 },
    }
    const validate = ajv.compile(RunReportDocumentSchema)
    expect(validate(run)).toBe(true)
    expect(validate({ ...run, built: null, removed: null })).toBe(true)
    expect(validate({ ...run, gate: 'maybe' })).toBe(false)
    expect(validate({ ...run, criteria: [{ criterion: 'C1', from: 'unverified', to: 'done' }] })).toBe(false)
  })

  test('outcome: a run outcome type-checks over the shapes; an unavailability record validates', () => {
    const outcome: RunOutcome = {
      version: RUN_OUTCOME_VERSION,
      run: { gate: 'pass', reportRef: 'run-report' },
      cards: [{
        cardId: 'card-1', code: 'US-AAAAA', status: 'gaps',
        criteria: [{ id: 'C1', status: 'failing', evidence: [{ kind: 'test', ref: 'x', runId: 'run-1' }] }],
        gaps: [], unavailable: [unavailability], built: { files: [], pieces: [] }, removed: [], unbuilt: ['orders'], usage,
      }],
    }
    expect(outcome.cards[0].unbuilt).toEqual(['orders'])
    expect(outcome.cards[0].criteria[0].status).toBe('failing')
    const validate = ajv.compile(UnavailabilitySchema)
    expect(validate(unavailability)).toBe(true)
    expect(validate({ ...unavailability, retryWhen: { kind: 'after', at: AT } })).toBe(true)
    expect(validate({ ...unavailability, reason: 'down' })).toBe(false)
  })

  test('creation plan: story mode and monolith mode', () => {
    const validate = ajv.compile(CreationPlanSchema)
    const stories: CreationPlan = {
      version: CREATION_PLAN_VERSION, mode: CreationMode.Stories,
      drafts: [
        { ref: 'D1', story: 'A buyer orders', area: 'user', kind: 'flow', order: 1, requirements: ['R1'], primary: true,
          criteria: [{ id: 'C1', statement: 'An order is placed', kind: 'ui', requirements: ['R1'], verify: ['e2e'], status: 'unverified' }] },
        { ref: 'D2', story: 'A buyer finds an order', area: 'user', kind: 'connective', order: 2, after: 'D1', requirements: [], criteria: [] },
        { ref: 'D3', story: 'Export orders', area: 'admin', kind: 'suggested', order: 3, requirements: [], criteria: [] },
      ],
      grouping: { specs: [{ title: 'Orders', summary: '…', cards: ['D1', 'D2'], features: [] }], loose: ['D3'] },
      decisions: [{ id: 'R9', kind: 'not-planned', reason: 'Out of scope', by: 'analyst', at: AT }],
    }
    expect(validate(stories)).toBe(true)
    const monolith: CreationPlan = {
      version: CREATION_PLAN_VERSION, mode: CreationMode.Monolith, drafts: [], grouping: { specs: [] }, decisions: [],
      acceptance: { version: 1, flows: [{ id: 'F1', title: 'Order', narrative: '…', requirements: ['R1'], criteria: [] }] },
      subSpecs: [{ app: 'shop', body: '# Shop' }],
    }
    expect(validate(monolith)).toBe(true)
    expect(validate({ ...monolith, mode: 'cards' })).toBe(false)
    expect(validate({ ...stories, drafts: [{ ...stories.drafts[0], ref: 'US-1' }] })).toBe(false)
    expect(validate({ ...stories, drafts: [{ ...stories.drafts[0], kind: 'extra' }] })).toBe(false)
    expect(Object.values(CreationMode)).toEqual(['stories', 'monolith'] as CreationMode[])
  })

  test('flow contract: an optional design field — a design without it and one with it both validate', () => {
    const validate = ajv.compile(WorkcardDesignSchema)
    const design = (extra: Partial<WorkcardDesign> = {}): WorkcardDesign => workcardDesignHelper.emptyWorkcardDesign({
      code: 'US-ABC12', narrative: 'A visitor books a slot.', area: ProjectArea.User, ...extra,
    })
    const flow: FlowContract = {
      flows: [{
        id: 'F1',
        steps: [
          { text: 'The visitor opens the slots', actor: 'person', screen: 'booking-overview', criteria: ['C1'] },
          { text: 'They book one', actor: 'person', screen: 'booking-overview', action: 'book', store: 'booking', endpoint: 'booking/create',
            model: 'booking', resource: 'booking', guard: 'user', criteria: ['C2'] },
          { text: 'A reminder goes out', actor: 'worker', criteria: [] },
        ],
      }],
    }
    expect(validate(design())).toBe(true)
    expect(validate(design({ flow }))).toBe(true)
    expect(validate({ ...design(), flow: null })).toBe(true)
    expect(ajv.compile(FlowContractSchema)(flow)).toBe(true)
    const step = flow.flows[0].steps[0]
    expect(validate(design({ flow: { flows: [{ id: 'F1', steps: [{ ...step, actor: 'robot' as never }] }] } }))).toBe(false)
    expect(validate(design({ flow: { flows: [{ id: 'F1', steps: [{ ...step, criteria: ['crit-1'] }] }] } }))).toBe(false)
    expect(validate(design({ flow: { flows: [{ id: 'F1', steps: [{ ...step, extra: 1 } as never] }] } }))).toBe(false)
  })

  test('exported through the barrel', () => {
    for (const name of [
      'CardGapsDocumentSchema', 'TestReportDocumentSchema', 'RunReportDocumentSchema', 'UnavailabilitySchema', 'CreationPlanSchema',
      'FlowContractSchema', 'RequirementLedgerSchema', 'RequirementDecisionSchema', 'AcceptanceDocumentSchema', 'CreationMode',
      'TestLevel', 'CheckJobKind', 'TestEnv', 'TEST_ENV_TABLE', 'TEST_STACK_ON', 'BROWSER_SESSION_LIMITS', 'CARD_GAPS_VERSION', 'RUN_OUTCOME_VERSION',
      'TEST_IAM_PERSONA_COOKIE', 'TEST_OWNER_PERSONA', 'TEST_DISPATCHER_PATH',
      'TEST_REPORT_VERSION', 'RUN_REPORT_VERSION', 'CREATION_PLAN_VERSION',
    ]) {
      expect((barrel as Record<string, unknown>)[name]).toBeDefined()
    }
  })
})

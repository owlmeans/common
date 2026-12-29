import { describe, expect, test } from 'bun:test'
import Ajv from 'ajv'
import { CodeScope, CodeStyle, FORMER_CODES_FIELD, makeSchemaRegistry, MAX_FORMER_CODES, SpecificationFormat, WorkcardKind } from '@owlmeans/planning'
import { ProjectArea } from '../src/areas/consts.js'
import { UserStoryKind } from '../src/ba/consts.js'
import {
  VIABLE_BUG_TYPE, VIABLE_BUGFIX_CODE_PREFIX, VIABLE_BUGFIX_TYPE, VIABLE_BUGFIX_TYPE_SCHEMA, VIABLE_IMPROVEMENT_TYPE_SCHEMA,
  ViableBugfixFieldsSchema, ViableImprovementFieldsSchema,
  VIABLE_CONTAINER_TYPES, VIABLE_FEATURE_MEMBERS, VIABLE_FEATURE_TYPE, VIABLE_FEATURE_TYPE_SCHEMA, VIABLE_FLOW_SCHEMAS,
  VIABLE_IMPROVEMENT_TYPE, VIABLE_LEAF_TYPES, VIABLE_PROJECT_TYPE, VIABLE_SPEC_CARD_MEMBERS, VIABLE_SPEC_CARD_TYPE,
  VIABLE_SPEC_CARD_TYPE_SCHEMA, VIABLE_TASK_TYPE, VIABLE_TYPE_SCHEMAS, VIABLE_USER_STORY_TYPE, VIABLE_WORK_FLOW,
  VIABLE_WORK_SLOTS, VIABLE_WORK_TYPE_SCHEMAS, VIABLE_WORK_TYPES, VIABLE_WORKCARD_FLOW, ViableFeatureFieldsSchema,
  ViableInitScope, ViableProjectFieldsSchema, ViableSpecCardFieldsSchema, ViableSpecCategory, ViableSpecOrigin,
  ViableTaskFieldsSchema, ViableTypeBy, VIABLE_TYPE_REASON_MAX,
  ViableWorkcardFieldsSchema, viableWorkHelper,
} from '../src/planning/index.js'
import {
  TASK_OPERATIONS_VERSION, TaskOperationKind, TaskOperationStatus, TaskOperationsSchema, WORK_PLAN_VERSION,
  WORK_PROPOSALS_VERSION, WorkBatchKind, WorkDesignOutcome, WorkOutcome, WorkPlanSchema, WorkPlanStage, WorkProposalKind, WorkProposalStatus, WorkProposalsSchema,
} from '../src/work/index.js'

const ajv = new Ajv({ allErrors: true, strict: false })

describe('viable-common — work card types', () => {
  test('six work types share one flow, one slot set and a code prefix each', () => {
    expect(VIABLE_WORK_FLOW).toBe(VIABLE_WORKCARD_FLOW)
    expect(VIABLE_WORK_TYPE_SCHEMAS.map(type => type.type)).toEqual([...VIABLE_WORK_TYPES])
    expect(VIABLE_WORK_TYPE_SCHEMAS.map(type => type.code?.prefix)).toEqual(['US-', 'SPEC-', 'FEAT-', 'IMP-', 'TASK-', 'FIX-'])
    for (const type of VIABLE_WORK_TYPE_SCHEMAS) {
      expect(type.kind).toBe(WorkcardKind.Card)
      expect(type.flows).toEqual([VIABLE_WORK_FLOW])
      expect(type.specifications).toBe(VIABLE_WORK_SLOTS)
      expect(type.code).toEqual(expect.objectContaining({ style: CodeStyle.Random, length: 5, uppercase: true, uniqueWithin: CodeScope.Parent }))
      expect(type.retypes).toEqual(VIABLE_WORK_TYPES.filter(other => other !== type.type))
    }
    expect(VIABLE_WORK_SLOTS.map(slot => [slot.category, slot.format, slot.revisioned])).toEqual([
      [ViableSpecCategory.Design, SpecificationFormat.Json, true],
      [ViableSpecCategory.Requirements, SpecificationFormat.Json, true],
      [ViableSpecCategory.Plan, SpecificationFormat.Json, true],
      [ViableSpecCategory.Operations, SpecificationFormat.Json, true],
      [ViableSpecCategory.Proposals, SpecificationFormat.Json, true],
      [ViableSpecCategory.Summary, SpecificationFormat.Json, true],
      [ViableSpecCategory.RunDesign, SpecificationFormat.Json, true],
      [ViableSpecCategory.Acceptance, SpecificationFormat.Json, true],
      [ViableSpecCategory.Gaps, SpecificationFormat.Json, true],
      [ViableSpecCategory.TestReport, SpecificationFormat.Json, true],
      [ViableSpecCategory.RunReport, SpecificationFormat.Json, true],
      [ViableSpecCategory.SubSpec, SpecificationFormat.Markdown, true],
      [ViableSpecCategory.Specification, SpecificationFormat.Markdown, true],
      [ViableSpecCategory.Vision, SpecificationFormat.Markdown, true],
      [ViableSpecCategory.Analysis, SpecificationFormat.Markdown, true],
      [ViableSpecCategory.Ux, SpecificationFormat.Markdown, true],
      [ViableSpecCategory.Ui, SpecificationFormat.Markdown, true],
      [ViableSpecCategory.Architecture, SpecificationFormat.Markdown, true],
      [ViableSpecCategory.Actions, SpecificationFormat.Json, true],
      [ViableSpecCategory.FixLedger, SpecificationFormat.Json, true],
      [ViableSpecCategory.Handoff, SpecificationFormat.Json, true],
    ])
  })

  test('a spec holds features, leaves and (by the schema) specs; a feature holds leaves; a leaf holds nothing', () => {
    expect(VIABLE_CONTAINER_TYPES).toEqual([VIABLE_SPEC_CARD_TYPE, VIABLE_FEATURE_TYPE])
    expect(VIABLE_LEAF_TYPES).toEqual([VIABLE_USER_STORY_TYPE, VIABLE_IMPROVEMENT_TYPE, VIABLE_TASK_TYPE, VIABLE_BUGFIX_TYPE])
    expect(VIABLE_SPEC_CARD_TYPE_SCHEMA.children?.types).toEqual([...VIABLE_SPEC_CARD_MEMBERS])
    expect(VIABLE_FEATURE_TYPE_SCHEMA.children?.types).toEqual([...VIABLE_FEATURE_MEMBERS])
    expect(VIABLE_SPEC_CARD_MEMBERS).toContain(VIABLE_SPEC_CARD_TYPE)
    expect(VIABLE_FEATURE_MEMBERS).not.toContain(VIABLE_FEATURE_TYPE)
    expect(VIABLE_SPEC_CARD_TYPE_SCHEMA.parents?.types).toEqual([VIABLE_PROJECT_TYPE, VIABLE_SPEC_CARD_TYPE])
    for (const type of VIABLE_WORK_TYPE_SCHEMAS.filter(schema => VIABLE_LEAF_TYPES.includes(schema.type))) {
      expect(type.children).toBeUndefined()
      expect(type.parents?.types).toEqual([VIABLE_PROJECT_TYPE, VIABLE_SPEC_CARD_TYPE, VIABLE_FEATURE_TYPE])
    }
  })

  test('every work type compiles in the registry and keeps `formerCodes`, `typeBy` and `typeReason` in its fields', () => {
    const registry = makeSchemaRegistry({ version: 1, types: VIABLE_TYPE_SCHEMAS, flows: VIABLE_FLOW_SCHEMAS })
    const former = Array.from({ length: MAX_FORMER_CODES }, (_, index) => `US-A${index}`)
    for (const type of VIABLE_WORK_TYPES) {
      const base = type === VIABLE_USER_STORY_TYPE ? { area: ProjectArea.Guest, primary: false } : {}
      expect(registry.validator(type)({ ...base, [FORMER_CODES_FIELD]: former, typeBy: ViableTypeBy.Model }), type).toBe(true)
      expect(registry.validator(type)({ ...base, typeBy: ViableTypeBy.Model, typeReason: 'It changes configuration only.' }), type).toBe(true)
      expect(registry.validator(type)({ ...base, typeReason: 'x'.repeat(VIABLE_TYPE_REASON_MAX + 1) }), type).toBe(false)
      expect(viableWorkHelper.fieldsFor(type, { typeReason: 'kept' })).toMatchObject({ typeReason: 'kept' })
      expect(registry.validator(type)({ ...base, [FORMER_CODES_FIELD]: [...former, 'US-OVER'] }), type).toBe(false)
      expect(registry.validator(type)({ ...base, typeBy: null }), type).toBe(true)
    }
  })

  test('each kind declares its own fields and refuses another kind\'s', () => {
    const spec = ajv.compile(ViableSpecCardFieldsSchema)
    const feature = ajv.compile(ViableFeatureFieldsSchema)
    const task = ajv.compile(ViableTaskFieldsSchema)
    const story = ajv.compile(ViableWorkcardFieldsSchema)

    expect(spec({ warning: '2 of 3', origin: ViableSpecOrigin.Together })).toBe(true)
    expect(spec({ area: ProjectArea.User })).toBe(false)
    expect(feature({ area: ProjectArea.Admin, actor: null, kind: UserStoryKind.Flow })).toBe(true)
    expect(feature({ primary: false })).toBe(false)
    expect(task({ warning: '' })).toBe(true)
    expect(task({ value: 'secret' })).toBe(false)
    expect(story({ area: ProjectArea.User, primary: false, typeBy: ViableTypeBy.Person, formerCodes: ['FEAT-ABCDE'] })).toBe(true)
  })

  test('a bugfix is improvement-shaped: its fields, its parents, a FIX- code — the reserved bug type untouched', () => {
    expect(VIABLE_BUGFIX_TYPE).toBe('viable:bugfix')
    expect(VIABLE_BUGFIX_CODE_PREFIX).toBe('FIX-')
    expect(VIABLE_BUGFIX_TYPE_SCHEMA.code?.prefix).toBe('FIX-')
    expect(ViableBugfixFieldsSchema).toBe(ViableImprovementFieldsSchema)
    expect(VIABLE_BUGFIX_TYPE_SCHEMA.parents).toEqual(VIABLE_IMPROVEMENT_TYPE_SCHEMA.parents)
    expect(VIABLE_BUGFIX_TYPE_SCHEMA.specifications).toBe(VIABLE_IMPROVEMENT_TYPE_SCHEMA.specifications)
    expect(VIABLE_SPEC_CARD_MEMBERS).toContain(VIABLE_BUGFIX_TYPE)
    expect(VIABLE_FEATURE_MEMBERS).toContain(VIABLE_BUGFIX_TYPE)
    expect(VIABLE_IMPROVEMENT_TYPE_SCHEMA.retypes).toContain(VIABLE_BUGFIX_TYPE)
    expect(VIABLE_WORK_TYPES).not.toContain(VIABLE_BUG_TYPE)
    expect(viableWorkHelper.isWorkCard({ kind: WorkcardKind.Card, type: VIABLE_BUGFIX_TYPE } as never)).toBe(true)
    expect(viableWorkHelper.fieldsFor(VIABLE_BUGFIX_TYPE, { area: ProjectArea.User, primary: true })).toEqual({ area: ProjectArea.User })
  })

  test('a project records the confirm\'s choice — preview only or the first spec implemented', () => {
    const project = ajv.compile(ViableProjectFieldsSchema)

    expect(project({ initScope: ViableInitScope.Implement })).toBe(true)
    expect(project({ initScope: ViableInitScope.Preview })).toBe(true)
    expect(project({ initScope: null })).toBe(true)
    expect(project({ initScope: 'everything' })).toBe(false)
  })
})

describe('viable-common — the work helper', () => {
  test('tells work cards and containers apart and finds a member\'s container', () => {
    const card = (type: string) => ({ kind: WorkcardKind.Card, type }) as never
    expect(viableWorkHelper.isWorkCard(card(VIABLE_TASK_TYPE))).toBe(true)
    expect(viableWorkHelper.isWorkCard(card('viable:bug'))).toBe(false)
    expect(viableWorkHelper.isWorkCard({ kind: WorkcardKind.Project, type: VIABLE_USER_STORY_TYPE } as never)).toBe(false)
    expect(viableWorkHelper.isContainer(card(VIABLE_FEATURE_TYPE))).toBe(true)
    expect(viableWorkHelper.isContainer(card(VIABLE_USER_STORY_TYPE))).toBe(false)
    expect(viableWorkHelper.containerIdOf({ parent: 'project', parents: ['project', 'spec'] })).toBe('spec')
    expect(viableWorkHelper.containerIdOf({ parent: 'project', parents: ['project'] })).toBeUndefined()
  })

  test('fits fields to a type: undeclared keys dropped, a story\'s required ones filled', () => {
    const story = { area: ProjectArea.User, primary: false, landing: true, actor: 'human', formerCodes: ['FEAT-AAAAA'] }

    expect(viableWorkHelper.fieldsFor(VIABLE_TASK_TYPE, story)).toEqual({ formerCodes: ['FEAT-AAAAA'] })
    expect(viableWorkHelper.fieldsFor(VIABLE_FEATURE_TYPE, story)).toEqual({ area: ProjectArea.User, actor: 'human', formerCodes: ['FEAT-AAAAA'] })
    expect(viableWorkHelper.fieldsFor(VIABLE_USER_STORY_TYPE, { warning: 'x' })).toEqual({ warning: 'x', area: ProjectArea.Guest, primary: false })
    expect(viableWorkHelper.unsetFor(VIABLE_TASK_TYPE, story)).toEqual(['fields.area', 'fields.primary', 'fields.landing', 'fields.actor'])
  })
})

describe('viable-common — work documents', () => {
  test('a plan names its members, steps, targets and outcomes, and only grows optional', () => {
    const plan = ajv.compile(WorkPlanSchema)

    expect(plan({ version: WORK_PLAN_VERSION, steps: ['design', 'implement'] })).toBe(true)
    expect(plan({
      version: WORK_PLAN_VERSION,
      members: [{ card: 'c1', code: 'US-AAAAA' }, { card: 'c2', code: null }],
      steps: ['registry', 'api', 'reconcile'],
      targets: [{ unit: 'IMP-AAAAA', part: 'screen:orders', path: 'sources/web/src/orders.tsx', change: 'Sort by date' }],
      helpers: ['widget'], rationale: 'Only the list changes', decisions: ['One orders store'], notes: null,
      outcomes: [{ card: 'c1', outcome: WorkOutcome.Completed }, { card: 'c2', outcome: WorkOutcome.Dropped, reason: 'design failed' }],
    })).toBe(true)
    expect(plan({
      version: WORK_PLAN_VERSION, steps: [],
      drafts: [{ ref: 'd-1', narrative: 'As a manager, I export the orders', area: 'admin' }, { ref: 'd-2', narrative: 'x', card: 'c9', code: 'US-BBBBB' }],
    })).toBe(true)
    expect(plan({ version: WORK_PLAN_VERSION, steps: [], drafts: [{ ref: 'd-1', narrative: '' }] })).toBe(false)
    expect(plan({ version: WORK_PLAN_VERSION })).toBe(false)
    expect(plan({ version: WORK_PLAN_VERSION, steps: [], targets: [{ unit: 'x', part: 'y' }] })).toBe(false)
  })

  test('a container\'s plan carries its batches, its own unit and where a budget stop halted it — all optional', () => {
    const plan = ajv.compile(WorkPlanSchema)

    expect(plan({
      version: WORK_PLAN_VERSION, steps: [],
      members: [{ card: 'c1', code: 'US-AAAAA' }, { card: 'c3', code: 'IMP-CCCCC' }],
      batches: [
        { kind: WorkBatchKind.Pass, members: [{ card: 's1', code: 'SPEC-SSSSS' }, { card: 'c1', code: 'US-AAAAA' }], own: true, reason: 'One pass' },
        { kind: WorkBatchKind.Improvements, members: [{ card: 'c3', code: 'IMP-CCCCC' }], own: null, reason: null },
      ],
      own: { card: 's1', code: 'SPEC-SSSSS', requirements: ['S1'], covered: ['S2'] },
      halted: 1,
    })).toBe(true)
    expect(plan({ version: WORK_PLAN_VERSION, steps: [], batches: null, own: null, halted: null })).toBe(true)
    expect(plan({ version: WORK_PLAN_VERSION, steps: [], batches: [{ kind: 'everything', members: [] }] })).toBe(false)
    expect(plan({ version: WORK_PLAN_VERSION, steps: [], batches: [{ kind: WorkBatchKind.Tasks }] })).toBe(false)
    expect(plan({ version: WORK_PLAN_VERSION, steps: [], own: { code: 'SPEC-SSSSS' } })).toBe(false)
    expect(plan({ version: WORK_PLAN_VERSION, steps: [], halted: -1 })).toBe(false)
  })

  test('a plan of slices names what is built, in order, how each ended, and why it was changed — all optional', () => {
    const plan = ajv.compile(WorkPlanSchema)
    const slice = { key: 'flow:F1', card: 'c1', code: 'SPEC-AAAAA', title: 'Orders', flow: 'F1', app: 'admin', area: 'operator', deps: [], criteria: ['F1.C1'] }

    expect(plan({
      version: WORK_PLAN_VERSION, steps: [],
      slices: [slice, { key: 'story:US-BBBBB', card: 'c2', code: 'US-BBBBB', title: 'x', deps: ['flow:F1'], criteria: [], reason: 'Reads the orders', outcome: 'gaps', outcomeReason: 'C2 fails' }],
      reworks: [{ at: '2026-12-19T10:00:00.000Z', stage: WorkPlanStage.Development, reason: 'F3 added after the design' }],
    })).toBe(true)
    expect(plan({ version: WORK_PLAN_VERSION, steps: [], slices: null, reworks: null })).toBe(true)
    expect(plan({ version: WORK_PLAN_VERSION, steps: [], slices: [{ ...slice, outcome: 'done' }] })).toBe(false)
    expect(plan({ version: WORK_PLAN_VERSION, steps: [], slices: [{ ...slice, criteria: undefined }] })).toBe(false)
    expect(plan({ version: WORK_PLAN_VERSION, steps: [], reworks: [{ at: 'x', stage: 'test', reason: 'y' }] })).toBe(false)
  })

  test('a planned run\'s plan records the design decisions its development reads — all optional', () => {
    const plan = ajv.compile(WorkPlanSchema)

    expect(plan({
      version: WORK_PLAN_VERSION, steps: [], batching: true, ownScope: false, covered: ['S1'], noOwn: null, combined: false,
      passUnits: ['US-AAAAA', 'US-BBBBB'],
      batches: [{ kind: WorkBatchKind.Pass, members: [{ card: 'c1', code: 'US-AAAAA' }, { card: 'c2', code: 'US-BBBBB' }], units: ['US-AAAAA'] }],
      designs: [
        { card: 'c1', code: 'US-AAAAA', outcome: WorkDesignOutcome.Designed, built: true },
        { card: 'c2', code: 'US-BBBBB', outcome: WorkDesignOutcome.Dropped, reason: 'its screen could not be placed' },
      ],
    })).toBe(true)
    expect(plan({ version: WORK_PLAN_VERSION, steps: [], designs: [{ card: 'c1', outcome: 'built' }] })).toBe(false)
    expect(plan({ version: WORK_PLAN_VERSION, steps: [], designs: [{ code: 'US-AAAAA', outcome: WorkDesignOutcome.Designed }] })).toBe(false)
  })

  test('a task\'s operations keep its design\'s answers — yes or no by confirmation id, never a value', () => {
    const operations = ajv.compile(TaskOperationsSchema)
    const operation = { id: 'op-1', kind: TaskOperationKind.Variable, name: 'MAIL_HOST', status: TaskOperationStatus.Planned, note: 'set' }

    expect(operations({ version: TASK_OPERATIONS_VERSION, operations: [operation], answers: { 'task:t1:question:question@ab12': true } })).toBe(true)
    expect(operations({ version: TASK_OPERATIONS_VERSION, operations: [operation], answers: null })).toBe(true)
    expect(operations({ version: TASK_OPERATIONS_VERSION, operations: [operation], answers: { 'task:t1:question:q': 'yes' } })).toBe(false)
  })

  test('a task\'s operations carry names, statuses, counts and backup ids — never a value', () => {
    const operations = ajv.compile(TaskOperationsSchema)
    const operation = { id: 'op-1', kind: TaskOperationKind.DatabaseChange, name: 'orders', status: TaskOperationStatus.Done, backupId: 'b-1', rows: 3 }

    expect(operations({ version: TASK_OPERATIONS_VERSION, operations: [operation] })).toBe(true)
    expect(operations({ version: TASK_OPERATIONS_VERSION, operations: [{ ...operation, value: 'new' }] })).toBe(false)
    expect(operations({ version: TASK_OPERATIONS_VERSION, operations: [{ ...operation, kind: TaskOperationKind.Secret, name: 'STRIPE_KEY', status: TaskOperationStatus.Waiting }] })).toBe(true)
  })

  test('proposals are accepted or dismissed one by one', () => {
    const proposals = ajv.compile(WorkProposalsSchema)
    const item = { id: 'p-1', kind: WorkProposalKind.Focus, title: 'Move exports out', status: WorkProposalStatus.Open, requirements: ['R3'] }

    expect(proposals({ version: WORK_PROPOSALS_VERSION, items: [item] })).toBe(true)
    expect(proposals({ version: WORK_PROPOSALS_VERSION, items: [{ ...item, requirements: ['X1'] }] })).toBe(false)
    expect(proposals({ version: WORK_PROPOSALS_VERSION, items: [{ ...item, status: 'maybe' }] })).toBe(false)
  })
})

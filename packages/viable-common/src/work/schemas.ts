import type { JSONSchemaType } from 'ajv'
import { CODE_MAX } from '@owlmeans/planning'
import { REQUIREMENT_ID_PATTERN } from '../ba/consts.js'
import { RUN_SLICE_STATUSES } from '../reports/consts.js'
import {
  CONTAINER_INTEGRATION_ID_MAX, CONTAINER_SUMMARY_LIST_MAX, TASK_OPERATIONS_MAX, TaskOperationKind, TaskOperationStatus,
  WORK_NAME_MAX, WORK_PLAN_CRITERIA_MAX, WORK_PLAN_LIST_MAX, WORK_PLAN_REWORKS_MAX, WORK_PLAN_SLICES_MAX, WORK_PROPOSALS_MAX,
  WORK_STEP_KEY_MAX, WORK_TEXT_MAX, WorkBatchKind, WorkDesignOutcome, WorkOutcome, WorkPlanStage, WorkProposalKind, WorkProposalStatus,
} from './consts.js'
import type {
  ContainerIntegration, ContainerSummary, ContainerSummaryChild, TaskOperation, TaskOperations, WorkPlan, WorkProposal,
  WorkProposals,
} from './types.js'

const text = (max: number = WORK_TEXT_MAX) => ({ type: 'string', maxLength: max }) as const
const name = { type: 'string', minLength: 1, maxLength: WORK_NAME_MAX } as const
const stepKey = { type: 'string', minLength: 1, maxLength: WORK_STEP_KEY_MAX } as const
const list = (items: object, max: number = WORK_PLAN_LIST_MAX) => ({ type: 'array', items, maxItems: max, nullable: true })

/**
 * The `plan` slot's body — a run's plan (`WORK_PLAN_VERSION`).
 *
 * Validated by the planning store before every write, like the design and the requirements. A
 * stored document only grows optional: a field added later is optional and nullable here. `steps`
 * and `helpers` are the engine's step catalogue keys — the catalogue, not this schema, decides
 * which exist.
 */
const member = {
  type: 'object',
  properties: { card: name, code: { ...name, nullable: true } },
  required: ['card'],
  additionalProperties: false,
} as const

export const WorkPlanSchema = {
  type: 'object',
  title: 'WorkPlan',
  description: 'A run\'s plan: its members, the steps it takes and the pieces it changes',
  properties: {
    version: { type: 'integer', minimum: 1 },
    members: list(member),
    drafts: list({
      type: 'object',
      properties: {
        ref: { type: 'string', minLength: 1, maxLength: 64 },
        narrative: { ...text(), minLength: 1 },
        area: { ...name, nullable: true },
        type: { ...name, nullable: true },
        card: { ...name, nullable: true },
        code: { ...name, nullable: true },
      },
      required: ['ref', 'narrative'],
      additionalProperties: false,
    }),
    steps: { type: 'array', items: stepKey, maxItems: WORK_PLAN_LIST_MAX },
    targets: list({
      type: 'object',
      properties: {
        unit: name,
        part: name,
        path: { ...text(1024), nullable: true },
        change: text(),
      },
      required: ['unit', 'part', 'change'],
      additionalProperties: false,
    }),
    helpers: list(stepKey),
    rationale: { ...text(), nullable: true },
    decisions: list(text()),
    notes: list(text()),
    outcomes: list({
      type: 'object',
      properties: {
        card: name,
        outcome: { type: 'string', enum: Object.values(WorkOutcome) },
        reason: { ...text(), nullable: true },
      },
      required: ['card', 'outcome'],
      additionalProperties: false,
    }),
    batches: list({
      type: 'object',
      properties: {
        kind: { type: 'string', enum: Object.values(WorkBatchKind) },
        members: { type: 'array', items: member, maxItems: WORK_PLAN_LIST_MAX },
        own: { type: 'boolean', nullable: true },
        reason: { ...text(), nullable: true },
        units: list(name),
      },
      required: ['kind', 'members'],
      additionalProperties: false,
    }),
    own: {
      type: 'object',
      nullable: true,
      properties: {
        card: name,
        code: { ...name, nullable: true },
        requirements: list({ type: 'string', minLength: 1, maxLength: WORK_NAME_MAX }),
        covered: list({ type: 'string', minLength: 1, maxLength: WORK_NAME_MAX }),
      },
      required: ['card'],
      additionalProperties: false,
    },
    halted: { type: 'integer', minimum: 0, nullable: true },
    // The design decisions development reads — each optional.
    batching: { type: 'boolean', nullable: true },
    ownScope: { type: 'boolean', nullable: true },
    covered: list({ type: 'string', minLength: 1, maxLength: WORK_NAME_MAX }),
    noOwn: { type: 'boolean', nullable: true },
    combined: { type: 'boolean', nullable: true },
    passUnits: list(name),
    designs: list({
      type: 'object',
      properties: {
        card: name,
        code: { ...name, nullable: true },
        outcome: { type: 'string', enum: Object.values(WorkDesignOutcome) },
        reason: { ...text(), nullable: true },
        built: { type: 'boolean', nullable: true },
      },
      required: ['card', 'outcome'],
      additionalProperties: false,
    }),
    slices: list({
      type: 'object',
      properties: {
        key: name,
        card: name,
        code: name,
        title: text(),
        flow: { ...name, nullable: true },
        app: { ...name, nullable: true },
        area: { ...name, nullable: true },
        deps: { type: 'array', items: name, maxItems: WORK_PLAN_SLICES_MAX },
        criteria: { type: 'array', items: name, maxItems: WORK_PLAN_CRITERIA_MAX },
        reason: { ...text(), nullable: true },
        outcome: { type: 'string', enum: [...RUN_SLICE_STATUSES, null], nullable: true },
        outcomeReason: { ...text(), nullable: true },
      },
      required: ['key', 'card', 'code', 'title', 'deps', 'criteria'],
      additionalProperties: false,
    }, WORK_PLAN_SLICES_MAX),
    reworks: list({
      type: 'object',
      properties: {
        at: { type: 'string', minLength: 1, maxLength: 64 },
        stage: { type: 'string', enum: Object.values(WorkPlanStage) },
        reason: text(),
      },
      required: ['at', 'stage', 'reason'],
      additionalProperties: false,
    }, WORK_PLAN_REWORKS_MAX),
  },
  required: ['version', 'steps'],
  additionalProperties: false,
} as unknown as JSONSchemaType<WorkPlan>

/** One task operation as it is STORED — names, statuses, counts and backup ids; there is no field a value could travel in. */
export const TaskOperationSchema = {
  type: 'object',
  title: 'TaskOperation',
  properties: {
    id: { type: 'string', minLength: 1, maxLength: 64, description: 'op-1, op-2…' },
    kind: { type: 'string', enum: Object.values(TaskOperationKind) },
    name: { ...name, description: 'The variable, secret, table, script or backup it is about; never a value' },
    status: { type: 'string', enum: Object.values(TaskOperationStatus) },
    backupId: { ...name, nullable: true, description: 'The backup taken before it, or the one restored' },
    rows: { type: 'integer', minimum: 0, nullable: true, description: 'Rows read or changed' },
    note: { ...text(1024), nullable: true, description: 'What happened, in the product\'s language; never a value' },
  },
  required: ['id', 'kind', 'name', 'status'],
  additionalProperties: false,
} as unknown as JSONSchemaType<TaskOperation>

/** The `operations` slot's body of a task card (`TASK_OPERATIONS_VERSION`). */
export const TaskOperationsSchema = {
  type: 'object',
  title: 'TaskOperations',
  description: 'What a task did: the operations, never a value',
  properties: {
    version: { type: 'integer', minimum: 1 },
    operations: { type: 'array', items: TaskOperationSchema, maxItems: TASK_OPERATIONS_MAX },
    // The design's answers by confirmation id — yes or no, never a value.
    answers: {
      type: 'object', nullable: true, required: [],
      propertyNames: { type: 'string', minLength: 1, maxLength: WORK_NAME_MAX },
      additionalProperties: { type: 'boolean' },
      maxProperties: TASK_OPERATIONS_MAX,
    },
  },
  required: ['version', 'operations'],
  additionalProperties: false,
} as unknown as JSONSchemaType<TaskOperations>

export const WorkProposalSchema = {
  type: 'object',
  title: 'WorkProposal',
  properties: {
    id: { type: 'string', minLength: 1, maxLength: 64, description: 'p-1, p-2…' },
    kind: { type: 'string', enum: Object.values(WorkProposalKind) },
    title: { ...name, description: 'The title the card would get' },
    summary: { ...text(), nullable: true, description: 'What it would do, in a sentence or two' },
    type: { ...name, nullable: true, description: 'The type of the card it would become' },
    cards: { ...list(name), description: 'Ids of existing cards it would take in' },
    requirements: { ...list({ type: 'string', pattern: REQUIREMENT_ID_PATTERN }), description: 'Ids of the stated requirements it would take along' },
    status: { type: 'string', enum: Object.values(WorkProposalStatus), description: 'The person decides; a new one waits for them' },
    reason: { ...text(), nullable: true, description: 'Why it is worth a card of its own' },
  },
  required: ['id', 'kind', 'title', 'status'],
  additionalProperties: false,
} as unknown as JSONSchemaType<WorkProposal>

/** The `proposals` slot's body (`WORK_PROPOSALS_VERSION`): a feature's focus split, a spec's derived members. */
export const WorkProposalsSchema = {
  type: 'object',
  title: 'WorkProposals',
  description: 'What a review proposes for a card — the person accepts or dismisses each one',
  properties: {
    version: { type: 'integer', minimum: 1 },
    items: { type: 'array', items: WorkProposalSchema, maxItems: WORK_PROPOSALS_MAX },
  },
  required: ['version', 'items'],
  additionalProperties: false,
} as unknown as JSONSchemaType<WorkProposals>

const memberCode = { type: 'string', minLength: 1, maxLength: CODE_MAX } as const

/** One member of a container's overview. */
export const ContainerSummaryChildSchema = {
  type: 'object',
  title: 'ContainerSummaryChild',
  properties: {
    code: memberCode,
    type: name,
    title: { ...text(), minLength: 1 },
    summary: text(),
  },
  required: ['code', 'type', 'title', 'summary'],
  additionalProperties: false,
} as unknown as JSONSchemaType<ContainerSummaryChild>

/** One integration requirement of a container. */
export const ContainerIntegrationSchema = {
  type: 'object',
  title: 'ContainerIntegration',
  properties: {
    id: { type: 'string', minLength: 1, maxLength: CONTAINER_INTEGRATION_ID_MAX },
    text: { ...text(), minLength: 1 },
    codes: { type: 'array', items: memberCode, maxItems: CONTAINER_SUMMARY_LIST_MAX },
    met: { type: 'boolean', nullable: true },
    note: { ...text(), nullable: true },
  },
  required: ['id', 'text', 'codes'],
  additionalProperties: false,
} as unknown as JSONSchemaType<ContainerIntegration>

/**
 * The `summary` slot's body of a container (`CONTAINER_SUMMARY_VERSION`). Validated by the planning store
 * before every write; `revisedAt` carries no `format` — the browser's planning validator compiles without
 * ajv-formats.
 */
export const ContainerSummarySchema = {
  type: 'object',
  title: 'ContainerSummary',
  description: 'A container\'s overview: what each member is, and what the members must do together',
  properties: {
    version: { type: 'integer', minimum: 1 },
    children: { type: 'array', items: ContainerSummaryChildSchema, maxItems: CONTAINER_SUMMARY_LIST_MAX },
    integration: { type: 'array', items: ContainerIntegrationSchema, maxItems: CONTAINER_SUMMARY_LIST_MAX },
    revisedAt: { type: 'string', minLength: 1, maxLength: 32, nullable: true },
  },
  required: ['version', 'children', 'integration'],
  additionalProperties: false,
} as unknown as JSONSchemaType<ContainerSummary>

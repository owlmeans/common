import type { JSONSchemaType } from 'ajv'
import { AREA_KEY_MAX, AREA_KEY_PATTERN } from '../areas/consts.js'
import { REQUIREMENT_ID_PATTERN } from '../ba/consts.js'
import { GAP_ID_PATTERN } from '../gaps/consts.js'
import {
  ACCEPTANCE_CRITERION_ID_PATTERN, ACCEPTANCE_FLOW_ID_PATTERN, CRITERION_KINDS, CRITERION_ORIGINS, CRITERION_STATUSES,
  EVIDENCE_KINDS, EVIDENCE_VERDICTS, VERIFY_METHODS,
} from './consts.js'
import type { AcceptanceCriterion, AcceptanceDocument, AcceptanceFlow, CriterionEvidence, EvidenceRef } from './types.js'

/**
 * The acceptance documents, as they are STORED — record-element schemas: hand-written and cast, every
 * optional key nullable with its type, every nullable enum listing `null`, no list bound (nothing a
 * person stated is ever cut). A stored document only grows optional.
 */

const evidenceRefProperties = {
  kind: { type: 'string', enum: [...EVIDENCE_KINDS] },
  ref: { type: 'string', minLength: 1 },
  runId: { type: 'string', nullable: true },
  excerpt: { type: 'string', nullable: true },
} as const

/** A pointer to what proves or disproves — on a gap, and the base of a criterion's evidence. */
export const EvidenceRefSchema = {
  type: 'object',
  title: 'EvidenceRef',
  properties: evidenceRefProperties,
  required: ['kind', 'ref'],
  additionalProperties: false,
} as unknown as JSONSchemaType<EvidenceRef>

/** One verdict appended to a criterion. */
export const CriterionEvidenceSchema = {
  type: 'object',
  title: 'CriterionEvidence',
  properties: {
    ...evidenceRefProperties,
    runId: { type: 'string', minLength: 1 },
    method: { type: 'string', enum: [...VERIFY_METHODS] },
    verdict: { type: 'string', enum: [...EVIDENCE_VERDICTS] },
    at: { type: 'string', minLength: 1 },
    flaky: { type: 'boolean', nullable: true },
  },
  required: ['kind', 'ref', 'runId', 'method', 'verdict', 'at'],
  additionalProperties: false,
} as unknown as JSONSchemaType<CriterionEvidence>

const requirementIds = {
  type: 'array', items: { type: 'string', pattern: REQUIREMENT_ID_PATTERN }, description: 'the ids of the stated requirements it serves',
} as const
const names = { type: 'array', items: { type: 'string', minLength: 1 }, nullable: true } as const

/** Said of what a writer of criteria leaves out: the platform and the person fill it. */
const KEPT = 'not yours to write: leave it out'

/** One acceptance criterion. */
export const AcceptanceCriterionSchema = {
  type: 'object',
  title: 'AcceptanceCriterion',
  properties: {
    id: { type: 'string', pattern: ACCEPTANCE_CRITERION_ID_PATTERN, description: 'C1, C2 …; in a document of several flows F1.C1' },
    statement: { type: 'string', minLength: 1, description: 'one testable sentence in the language of the person' },
    kind: { type: 'string', enum: [...CRITERION_KINDS], description: 'what it is about' },
    requirements: requirementIds,
    verify: { type: 'array', items: { type: 'string', enum: [...VERIFY_METHODS] }, description: 'every way it has to be proven' },
    status: { type: 'string', enum: [...CRITERION_STATUSES], description: 'unverified until something proves it' },
    evidence: { type: 'array', items: CriterionEvidenceSchema, nullable: true, description: KEPT },
    origin: { type: 'string', enum: [...CRITERION_ORIGINS, null], nullable: true, description: 'who wrote it' },
    assumption: {
      type: 'string', nullable: true, description: 'what you assumed where the requirement left it open, in the language of the person',
    },
    confirmed: { type: 'string', nullable: true, description: KEPT },
    gap: { type: 'string', pattern: GAP_ID_PATTERN, nullable: true, description: KEPT },
  },
  required: ['id', 'statement', 'kind', 'requirements', 'verify', 'status'],
  additionalProperties: false,
} as unknown as JSONSchemaType<AcceptanceCriterion>

/** One flow and its criteria. */
export const AcceptanceFlowSchema = {
  type: 'object',
  title: 'AcceptanceFlow',
  properties: {
    id: { type: 'string', pattern: ACCEPTANCE_FLOW_ID_PATTERN, description: 'F1, F2 …' },
    title: { type: 'string' },
    narrative: { type: 'string', description: 'the flow told as a story: who does what, and what the system answers' },
    area: {
      type: 'string', minLength: 1, maxLength: AREA_KEY_MAX, pattern: AREA_KEY_PATTERN.source, nullable: true,
      description: 'the area acting in it, by key',
    },
    app: { type: 'string', minLength: 1, nullable: true, description: 'the app serving it, by name, where the project has several' },
    step: { type: 'integer', minimum: 1, nullable: true, description: 'its place in the main flow of the card, from 1' },
    dependsOn: {
      type: 'array', items: { type: 'string', pattern: ACCEPTANCE_FLOW_ID_PATTERN }, nullable: true, description: 'the flows it builds on, by id',
    },
    creates: { ...names, description: 'the KEYS of the entities whose records it makes' },
    reads: { ...names, description: 'the KEYS of the entities it reads' },
    requirements: requirementIds,
    criteria: { type: 'array', items: AcceptanceCriterionSchema },
  },
  required: ['id', 'title', 'narrative', 'requirements', 'criteria'],
  additionalProperties: false,
} as unknown as JSONSchemaType<AcceptanceFlow>

/** The `acceptance` slot's body (`ACCEPTANCE_VERSION`). */
export const AcceptanceDocumentSchema = {
  type: 'object',
  title: 'AcceptanceDocument',
  description: 'A card\'s flows and the acceptance criteria that prove them',
  properties: {
    version: { type: 'integer', minimum: 1 },
    flows: { type: 'array', items: AcceptanceFlowSchema },
    specificationHash: { type: 'string', nullable: true, description: KEPT },
    issued: {
      type: 'object',
      nullable: true,
      description: KEPT,
      properties: {
        flows: { type: 'integer', minimum: 0, nullable: true },
        criteria: { type: 'integer', minimum: 0, nullable: true },
        flowCriteria: {
          type: 'object', nullable: true, required: [],
          propertyNames: { pattern: ACCEPTANCE_FLOW_ID_PATTERN },
          additionalProperties: { type: 'integer', minimum: 0 },
        },
      },
      required: [],
      additionalProperties: false,
    },
  },
  required: ['version', 'flows'],
  additionalProperties: false,
} as unknown as JSONSchemaType<AcceptanceDocument>

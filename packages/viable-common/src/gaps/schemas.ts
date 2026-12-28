import type { JSONSchemaType } from 'ajv'
import { EvidenceRefSchema } from '../acceptance/schemas.js'
import { ACCEPTANCE_CRITERION_ID_PATTERN } from '../acceptance/consts.js'
import { REQUIREMENT_ID_PATTERN } from '../ba/consts.js'
import {
  GAP_ANSWERS, GAP_AUTHORS, GAP_CAUSE_KINDS, GAP_EDITORS, GAP_FIX_KINDS, GAP_HINTS, GAP_ID_PATTERN, GAP_KINDS, GAP_STATUSES,
} from './consts.js'
import { VERIFY_METHODS } from '../acceptance/consts.js'
import type { CardGapsDocument, Gap, GapCause, GapInduction, GapProposal, GapQuestion } from './types.js'

/** A gap's question — a record-element schema: hand-written and cast, optional keys nullable. */
export const GapQuestionSchema = {
  type: 'object',
  title: 'GapQuestion',
  properties: {
    id: { type: 'string', minLength: 1 },
    text: { type: 'string' },
    context: { type: 'string', nullable: true },
    options: {
      type: 'array',
      items: {
        type: 'object',
        properties: { value: { type: 'string', enum: [...GAP_ANSWERS] }, label: { type: 'string' } },
        required: ['value', 'label'],
        additionalProperties: false,
      },
    },
    askedAt: { type: 'string' },
    answer: { type: 'string', enum: [...GAP_ANSWERS, null], nullable: true },
    answeredAt: { type: 'string', nullable: true },
  },
  required: ['id', 'text', 'options', 'askedAt'],
  additionalProperties: false,
} as unknown as JSONSchemaType<GapQuestion>

/** What a restoration proposed for a gap — a record-element schema, as {@link GapQuestionSchema}. */
export const GapProposalSchema = {
  type: 'object',
  title: 'GapProposal',
  properties: {
    id: { type: 'string', minLength: 1 },
    kind: { type: 'string', enum: [...GAP_FIX_KINDS] },
    change: { type: 'string' },
    reason: { type: 'string' },
    // As the review named them: a proposal may name a criterion the card does not hold.
    criterion: { type: 'string', nullable: true },
    requirement: { type: 'string', nullable: true },
    adds: { type: 'boolean', nullable: true },
    verify: { type: 'array', items: { type: 'string', enum: [...VERIFY_METHODS] }, nullable: true },
    hop: { type: 'string', nullable: true },
    patches: {
      type: 'array',
      nullable: true,
      items: {
        type: 'object',
        properties: { id: { type: 'string' }, patch: { type: 'object', additionalProperties: true, required: [] } },
        required: ['id', 'patch'],
        additionalProperties: false,
      },
    },
    reentry: { type: 'string', nullable: true },
    slice: { type: 'string', nullable: true },
    induced: { type: 'boolean', nullable: true },
    question: { ...GapQuestionSchema, nullable: true },
  },
  required: ['id', 'kind', 'change', 'reason'],
  additionalProperties: false,
} as unknown as JSONSchemaType<GapProposal>

/** What a restoration made of a person's gap naming no criterion — a record-element schema, as {@link GapQuestionSchema}. */
export const GapInductionSchema = {
  type: 'object',
  title: 'GapInduction',
  properties: {
    of: { type: 'string', minLength: 1 },
    criterion: { type: 'string', pattern: ACCEPTANCE_CRITERION_ID_PATTERN, nullable: true },
    statement: { type: 'string', nullable: true },
    hint: { type: 'string', enum: [...GAP_HINTS, null], nullable: true },
    at: { type: 'string' },
  },
  required: ['of', 'at'],
  additionalProperties: false,
} as unknown as JSONSchemaType<GapInduction>

/** Why a gap is there — a record-element schema, as {@link GapQuestionSchema}. */
export const GapCauseSchema = {
  type: 'object',
  title: 'GapCause',
  properties: {
    kind: { type: 'string', enum: [...GAP_CAUSE_KINDS] },
    text: { type: 'string', minLength: 1 },
    ref: { type: 'string', nullable: true },
    root: { type: 'string', pattern: GAP_ID_PATTERN, nullable: true },
  },
  required: ['kind', 'text'],
  additionalProperties: false,
} as unknown as JSONSchemaType<GapCause>

/** One gap, as it is stored — a record-element schema: hand-written and cast, optional keys nullable. */
export const GapSchema = {
  type: 'object',
  title: 'Gap',
  properties: {
    id: { type: 'string', pattern: GAP_ID_PATTERN },
    title: { type: 'string', nullable: true },
    cause: { ...GapCauseSchema, nullable: true },
    criterion: { type: 'string', pattern: ACCEPTANCE_CRITERION_ID_PATTERN, nullable: true },
    requirement: { type: 'string', pattern: REQUIREMENT_ID_PATTERN, nullable: true },
    kind: { type: 'string', enum: [...GAP_KINDS] },
    evidence: { type: 'array', items: EvidenceRefSchema },
    owner: {
      type: 'object',
      nullable: true,
      properties: {
        slice: { type: 'string', nullable: true },
        files: { type: 'array', items: { type: 'string' } },
        symbols: { type: 'array', items: { type: 'string' } },
      },
      required: ['files', 'symbols'],
      additionalProperties: false,
    },
    proposedFix: { type: 'string', nullable: true },
    status: { type: 'string', enum: [...GAP_STATUSES] },
    note: { type: 'string', nullable: true },
    by: { type: 'string', enum: [...GAP_AUTHORS, null], nullable: true },
    editedBy: { type: 'string', enum: [...GAP_EDITORS, null], nullable: true },
    proposal: { ...GapProposalSchema, nullable: true },
    induction: { ...GapInductionSchema, nullable: true },
  },
  required: ['id', 'kind', 'evidence', 'status'],
  additionalProperties: false,
} as unknown as JSONSchemaType<Gap>

/** The `gaps` slot's body (`CARD_GAPS_VERSION`). */
export const CardGapsDocumentSchema = {
  type: 'object',
  title: 'CardGapsDocument',
  description: 'What a card does not do yet, each gap named with its evidence and a proposed fix',
  properties: {
    version: { type: 'integer', minimum: 1 },
    gaps: { type: 'array', items: GapSchema },
    issued: { type: 'integer', minimum: 0, nullable: true },
  },
  required: ['version', 'gaps'],
  additionalProperties: false,
} as unknown as JSONSchemaType<CardGapsDocument>

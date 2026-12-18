import type { JSONSchemaType } from 'ajv'
import { EvidenceRefSchema } from '../acceptance/schemas.js'
import { ACCEPTANCE_CRITERION_ID_PATTERN } from '../acceptance/consts.js'
import { REQUIREMENT_ID_PATTERN } from '../ba/consts.js'
import { GAP_AUTHORS, GAP_ID_PATTERN, GAP_KINDS, GAP_STATUSES } from './consts.js'
import type { CardGapsDocument, Gap } from './types.js'

/** One gap, as it is stored — a record-element schema: hand-written and cast, optional keys nullable. */
export const GapSchema = {
  type: 'object',
  title: 'Gap',
  properties: {
    id: { type: 'string', pattern: GAP_ID_PATTERN },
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
  },
  required: ['version', 'gaps'],
  additionalProperties: false,
} as unknown as JSONSchemaType<CardGapsDocument>

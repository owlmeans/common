import type { JSONSchemaType } from 'ajv'
import { CRITERION_STATUSES } from '../../acceptance/consts.js'
import { REQUIREMENT_ID_PATTERN, RequirementKind } from '../consts.js'
import {
  LEDGER_PLACEMENT_KINDS, LEDGER_ROW_STATUSES, REQUIREMENT_DECISION_AUTHORS, REQUIREMENT_DECISION_KINDS,
} from './consts.js'
import type { RequirementDecision, RequirementLedger } from './types.js'

/** One decision about a requirement, as `RequirementsDocument.decisions` stores it. */
export const RequirementDecisionSchema = {
  type: 'object',
  title: 'RequirementDecision',
  properties: {
    id: { type: 'string', pattern: REQUIREMENT_ID_PATTERN },
    kind: { type: 'string', enum: [...REQUIREMENT_DECISION_KINDS] },
    reason: { type: 'string' },
    by: { type: 'string', enum: [...REQUIREMENT_DECISION_AUTHORS] },
    at: { type: 'string', minLength: 1 },
  },
  required: ['id', 'kind', 'reason', 'by', 'at'],
  additionalProperties: false,
} as unknown as JSONSchemaType<RequirementDecision>

const refs = { type: 'array', items: { type: 'string' } } as const

/**
 * The `ledger` slot's body (`REQUIREMENT_LEDGER_VERSION`): a snapshot a gate wrote, for display. Derived,
 * never edited — a record-element schema, hand-written and cast, optional keys nullable.
 */
export const RequirementLedgerSchema = {
  type: 'object',
  title: 'RequirementLedger',
  description: 'Every stated requirement end to end: placements, criteria, design, tests and what is open',
  properties: {
    version: { type: 'integer', minimum: 1 },
    rows: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          requirement: { type: 'string', pattern: REQUIREMENT_ID_PATTERN },
          card: { type: 'string', nullable: true },
          kind: { type: 'string', enum: Object.values(RequirementKind) },
          placements: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                kind: { type: 'string', enum: [...LEDGER_PLACEMENT_KINDS] },
                ref: { type: 'string', minLength: 1 },
                card: { type: 'string', nullable: true },
              },
              required: ['kind', 'ref'],
              additionalProperties: false,
            },
          },
          decision: { ...RequirementDecisionSchema, nullable: true },
          criteria: refs,
          design: { type: 'boolean' },
          tests: refs,
          gaps: refs,
          status: { type: 'string', enum: [...LEDGER_ROW_STATUSES] },
        },
        required: ['requirement', 'kind', 'placements', 'criteria', 'design', 'tests', 'gaps', 'status'],
        additionalProperties: false,
      },
    },
    criteria: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          ref: { type: 'string', minLength: 1 },
          card: { type: 'string', minLength: 1 },
          id: { type: 'string', minLength: 1 },
          requirements: refs,
          design: { type: 'boolean' },
          tests: refs,
          gaps: refs,
          status: { type: 'string', enum: [...CRITERION_STATUSES] },
        },
        required: ['ref', 'card', 'id', 'requirements', 'design', 'tests', 'gaps', 'status'],
        additionalProperties: false,
      },
    },
  },
  required: ['version', 'rows', 'criteria'],
  additionalProperties: false,
} as unknown as JSONSchemaType<RequirementLedger>

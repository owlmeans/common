import type { JSONSchemaType } from 'ajv'
import { AcceptanceCriterionSchema, AcceptanceDocumentSchema } from '../acceptance/schemas.js'
import { AREA_KEY_MAX, AREA_KEY_PATTERN } from '../areas/consts.js'
import { REQUIREMENT_ID_PATTERN } from '../ba/consts.js'
import { RequirementDecisionSchema } from '../ba/ledger/schemas.js'
import { CREATION_DRAFT_KINDS, CREATION_DRAFT_REF_PATTERN, CreationMode } from './consts.js'
import type { CreationPlan } from './types.js'

const cards = { type: 'array', items: { type: 'string' } } as const
const area = { type: 'string', minLength: 1, maxLength: AREA_KEY_MAX, pattern: AREA_KEY_PATTERN.source } as const

/**
 * The `creation-plan` slot's body (`CREATION_PLAN_VERSION`), as it is STORED — a record-element schema:
 * hand-written and cast, every optional key nullable with its type, no list bound.
 */
export const CreationPlanSchema = {
  type: 'object',
  title: 'CreationPlan',
  description: 'What the analysis drafted before confirm: stories or a monolithic spec, their grouping and decisions',
  properties: {
    version: { type: 'integer', minimum: 1 },
    mode: { type: 'string', enum: Object.values(CreationMode) },
    drafts: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          ref: { type: 'string', pattern: CREATION_DRAFT_REF_PATTERN },
          story: { type: 'string', minLength: 1 },
          area,
          kind: { type: 'string', enum: [...CREATION_DRAFT_KINDS] },
          order: { type: 'integer', minimum: 1 },
          after: { type: 'string', pattern: CREATION_DRAFT_REF_PATTERN, nullable: true },
          requirements: { type: 'array', items: { type: 'string', pattern: REQUIREMENT_ID_PATTERN } },
          criteria: { type: 'array', items: AcceptanceCriterionSchema },
          primary: { type: 'boolean', nullable: true },
        },
        required: ['ref', 'story', 'area', 'kind', 'order', 'requirements', 'criteria'],
        additionalProperties: false,
      },
    },
    grouping: {
      type: 'object',
      properties: {
        specs: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              title: { type: 'string' },
              summary: { type: 'string' },
              cards,
              features: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    title: { type: 'string' },
                    area,
                    capability: { type: 'string' },
                    cards,
                  },
                  required: ['title', 'area', 'capability', 'cards'],
                  additionalProperties: false,
                },
              },
            },
            required: ['title', 'summary', 'cards', 'features'],
            additionalProperties: false,
          },
        },
        loose: { ...cards, nullable: true },
      },
      required: ['specs'],
      additionalProperties: false,
    },
    decisions: { type: 'array', items: RequirementDecisionSchema },
    acceptance: { ...AcceptanceDocumentSchema, nullable: true },
    subSpecs: {
      type: 'array',
      nullable: true,
      items: {
        type: 'object',
        properties: {
          app: { type: 'string', minLength: 1 },
          body: { type: 'string' },
        },
        required: ['app', 'body'],
        additionalProperties: false,
      },
    },
  },
  required: ['version', 'mode', 'drafts', 'grouping', 'decisions'],
  additionalProperties: false,
} as unknown as JSONSchemaType<CreationPlan>

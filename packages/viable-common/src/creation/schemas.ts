import type { JSONSchemaType } from 'ajv'
import { AcceptanceCriterionSchema, AcceptanceDocumentSchema } from '../acceptance/schemas.js'
import { AREA_KEY_MAX, AREA_KEY_PATTERN } from '../areas/consts.js'
import { REQUIREMENT_ID_PATTERN } from '../ba/consts.js'
import { RequirementDecisionSchema } from '../ba/ledger/schemas.js'
import { CREATION_DRAFT_KINDS, CREATION_DRAFT_REF_PATTERN, CreationMode } from './consts.js'
import type { CreationPlan } from './types.js'

const cards = { type: 'array', items: { type: 'string' }, description: 'The refs of the drafts in it' } as const
const area = {
  type: 'string', minLength: 1, maxLength: AREA_KEY_MAX, pattern: AREA_KEY_PATTERN.source, description: 'The key of the area it is used in',
} as const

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
    mode: { type: 'string', enum: Object.values(CreationMode), description: 'stories: every draft becomes a card; monolith: one spec with flows' },
    drafts: {
      type: 'array',
      description: 'The stories in the order they are built; empty for a monolith',
      items: {
        type: 'object',
        properties: {
          ref: { type: 'string', pattern: CREATION_DRAFT_REF_PATTERN, description: 'D1, D2…' },
          story: { type: 'string', minLength: 1, description: 'One sentence: who, what, and what for' },
          area,
          kind: { type: 'string', enum: [...CREATION_DRAFT_KINDS] },
          order: { type: 'integer', minimum: 1, description: 'Its place in the build order, from 1' },
          after: { type: 'string', pattern: CREATION_DRAFT_REF_PATTERN, nullable: true, description: 'The ref of the draft it follows' },
          requirements: {
            type: 'array', items: { type: 'string', pattern: REQUIREMENT_ID_PATTERN }, description: 'The ids of the stated requirements it carries',
          },
          criteria: { type: 'array', items: AcceptanceCriterionSchema, description: 'What must be true when it is done' },
          primary: { type: 'boolean', nullable: true, description: 'The one story that shows what the product is' },
        },
        required: ['ref', 'story', 'area', 'kind', 'order', 'requirements', 'criteria'],
        additionalProperties: false,
      },
    },
    grouping: {
      type: 'object',
      description: 'How the drafts belong together',
      properties: {
        specs: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              title: { type: 'string' },
              summary: { type: 'string', description: 'What these cards achieve together, in a sentence or two' },
              cards,
              features: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    title: { type: 'string' },
                    area,
                    capability: { type: 'string', description: 'The one thing a person can do with it' },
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
        loose: { ...cards, nullable: true, description: 'The refs of the drafts that belong to no spec' },
      },
      required: ['specs'],
      additionalProperties: false,
    },
    decisions: { type: 'array', items: RequirementDecisionSchema, description: 'The stated requirements that are not built as stated, and why' },
    acceptance: { ...AcceptanceDocumentSchema, nullable: true, description: 'Of a monolith: the flows of the whole product and their criteria' },
    subSpecs: {
      type: 'array',
      nullable: true,
      description: 'Of a monolith split into apps: the part of each app',
      items: {
        type: 'object',
        properties: {
          app: { type: 'string', minLength: 1, description: 'The app\'s name' },
          body: { type: 'string', description: 'Its specification, in Markdown' },
        },
        required: ['app', 'body'],
        additionalProperties: false,
      },
    },
  },
  required: ['version', 'mode', 'drafts', 'grouping', 'decisions'],
  additionalProperties: false,
} as unknown as JSONSchemaType<CreationPlan>

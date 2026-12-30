import type { JSONSchemaType } from 'ajv'
import { ACCEPTANCE_CRITERION_ID_PATTERN, ACCEPTANCE_FLOW_ID_PATTERN } from '../../acceptance/consts.js'
import { FLOW_PREREQUISITE_KINDS, FLOW_RECORD_REACHES, FLOW_STEP_ACTORS } from './consts.js'
import type { FlowContract } from './types.js'

const seam = { type: 'string', minLength: 1, nullable: true } as const

const names = { type: 'array', items: { type: 'string', minLength: 1 }, nullable: true } as const

/**
 * The flow contract, as a design STORES it — a record-element schema: hand-written and cast, every
 * optional key nullable with its type, no list bound.
 */
export const FlowContractSchema = {
  type: 'object',
  title: 'FlowContract',
  description: 'Each main-flow step with the seams it crosses, screen to resource',
  properties: {
    flows: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string', pattern: ACCEPTANCE_FLOW_ID_PATTERN },
          unit: { type: 'string', nullable: true },
          steps: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                text: { type: 'string', minLength: 1 },
                actor: { type: 'string', enum: [...FLOW_STEP_ACTORS] },
                screen: seam,
                action: seam,
                store: seam,
                endpoint: seam,
                model: seam,
                resource: seam,
                guard: seam,
                audience: seam,
                creates: names,
                reads: names,
                prerequisites: {
                  type: 'array',
                  nullable: true,
                  items: {
                    type: 'object',
                    properties: {
                      kind: { type: 'string', enum: [...FLOW_PREREQUISITE_KINDS] },
                      name: { type: 'string', minLength: 1 },
                      note: { type: 'string', nullable: true },
                    },
                    required: ['kind', 'name'],
                    additionalProperties: false,
                  },
                },
                criteria: { type: 'array', items: { type: 'string', pattern: ACCEPTANCE_CRITERION_ID_PATTERN } },
              },
              required: ['text', 'actor', 'criteria'],
              additionalProperties: false,
            },
          },
        },
        required: ['id', 'steps'],
        additionalProperties: false,
      },
    },
    entities: {
      type: 'array',
      nullable: true,
      items: {
        type: 'object',
        properties: {
          name: { type: 'string', minLength: 1 },
          storage: seam,
          reach: { type: 'string', nullable: true, enum: [...FLOW_RECORD_REACHES, null] },
          creator: seam,
        },
        required: ['name'],
        additionalProperties: false,
      },
    },
  },
  required: ['flows'],
  additionalProperties: false,
} as unknown as JSONSchemaType<FlowContract>

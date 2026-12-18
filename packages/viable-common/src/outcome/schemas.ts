import type { JSONSchemaType } from 'ajv'
import { UNAVAILABILITY_REASONS, UNAVAILABILITY_REF_KINDS, UNAVAILABILITY_RETRY_KINDS } from './consts.js'
import type { BuiltInventory, Unavailability, UsageSummary } from './types.js'

/** One unavailability record, as a run report stores it — a record-element schema, hand-written and cast. */
export const UnavailabilitySchema = {
  type: 'object',
  title: 'Unavailability',
  properties: {
    id: { type: 'string', minLength: 1 },
    ref: {
      type: 'object',
      properties: {
        kind: { type: 'string', enum: [...UNAVAILABILITY_REF_KINDS] },
        id: { type: 'string', minLength: 1 },
      },
      required: ['kind', 'id'],
      additionalProperties: false,
    },
    requirements: { type: 'array', items: { type: 'string' } },
    members: { type: 'array', items: { type: 'string' } },
    evidenceVersion: { type: 'string' },
    reason: { type: 'string', enum: [...UNAVAILABILITY_REASONS] },
    retryWhen: {
      type: 'object',
      properties: {
        kind: { type: 'string', enum: [...UNAVAILABILITY_RETRY_KINDS] },
        at: { type: 'string', nullable: true },
      },
      required: ['kind'],
      additionalProperties: false,
    },
    decidedAt: { type: 'string', minLength: 1 },
  },
  required: ['id', 'ref', 'requirements', 'members', 'evidenceVersion', 'reason', 'retryWhen', 'decidedAt'],
  additionalProperties: false,
} as unknown as JSONSchemaType<Unavailability>

/** What a build left in the tree. */
export const BuiltInventorySchema = {
  type: 'object',
  title: 'BuiltInventory',
  properties: {
    files: { type: 'array', items: { type: 'string' } },
    pieces: { type: 'array', items: { type: 'string' } },
  },
  required: ['files', 'pieces'],
  additionalProperties: false,
} as unknown as JSONSchemaType<BuiltInventory>

/** What a build spent. Numbers only — a stored number is a double. */
export const UsageSummarySchema = {
  type: 'object',
  title: 'UsageSummary',
  properties: {
    calls: { type: 'number', minimum: 0 },
    inputTokens: { type: 'number', minimum: 0 },
    outputTokens: { type: 'number', minimum: 0 },
    cachedTokens: { type: 'number', minimum: 0 },
    ms: { type: 'number', minimum: 0 },
    costUsd: { type: 'number', minimum: 0, nullable: true },
  },
  required: ['calls', 'inputTokens', 'outputTokens', 'cachedTokens', 'ms'],
  additionalProperties: false,
} as unknown as JSONSchemaType<UsageSummary>

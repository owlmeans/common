import type { JSONSchemaType } from 'ajv'
import { GAP_ID_PATTERN } from '../gaps/consts.js'
import { ATTEMPT_ID_PATTERN, ATTEMPT_RESULTS, ATTEMPT_STAGES, ATTEMPT_TARGET_PATTERN } from './consts.js'
import type { AttemptEntry, AttemptWrite, CardAttemptsDocument } from './types.js'

/**
 * The retry log, as it is STORED — record-element schemas: hand-written and cast, every optional key nullable with
 * its type. The bounds are the helper's (`attemptsHelper.append`), never the schema's: a log written under other
 * bounds stays readable. Written by the engine only; a person reads it.
 */

const count = { type: 'integer', minimum: 0 } as const

/** One file a try wrote. */
export const AttemptWriteSchema = {
  type: 'object',
  title: 'AttemptWrite',
  properties: {
    path: { type: 'string', minLength: 1 },
    before: { type: 'string', nullable: true },
    after: { type: 'string', nullable: true },
  },
  required: ['path', 'before', 'after'],
  additionalProperties: false,
} as unknown as JSONSchemaType<AttemptWrite>

/** One try. */
export const AttemptEntrySchema = {
  type: 'object',
  title: 'AttemptEntry',
  properties: {
    id: { type: 'string', pattern: ATTEMPT_ID_PATTERN },
    target: { type: 'string', pattern: ATTEMPT_TARGET_PATTERN },
    criteria: { type: 'array', items: { type: 'string' }, nullable: true },
    gap: { type: 'string', pattern: GAP_ID_PATTERN, nullable: true },
    item: { type: 'string', nullable: true },
    stage: { type: 'string', enum: [...ATTEMPT_STAGES] },
    runId: { type: 'string', minLength: 1 },
    at: { type: 'string', minLength: 1 },
    failed: {
      type: 'object',
      properties: { summary: { type: 'string' }, ref: { type: 'string', nullable: true } },
      required: ['summary'],
      additionalProperties: false,
    },
    proposed: { type: 'string' },
    wrote: { type: 'array', items: AttemptWriteSchema },
    result: { type: 'string', enum: [...ATTEMPT_RESULTS] },
    observed: { type: 'string', nullable: true },
    circle: {
      type: 'object',
      nullable: true,
      properties: { of: { type: 'string', pattern: ATTEMPT_ID_PATTERN }, why: { type: 'string' } },
      required: ['of', 'why'],
      additionalProperties: false,
    },
  },
  required: ['id', 'target', 'stage', 'runId', 'at', 'failed', 'proposed', 'wrote', 'result'],
  additionalProperties: false,
} as unknown as JSONSchemaType<AttemptEntry>

/** The `attempts` slot's body (`CARD_ATTEMPTS_VERSION`). */
export const CardAttemptsDocumentSchema = {
  type: 'object',
  title: 'CardAttemptsDocument',
  description: 'What the agent tried on what failed, target by target, with what the recheck said about each try',
  properties: {
    version: { type: 'integer', minimum: 1 },
    entries: { type: 'array', items: AttemptEntrySchema },
    counts: {
      type: 'object',
      nullable: true,
      additionalProperties: {
        type: 'object',
        properties: { tries: count, circles: count },
        required: ['tries', 'circles'],
        additionalProperties: false,
      },
      required: [],
    },
    resets: { type: 'object', nullable: true, additionalProperties: { type: 'string', minLength: 1 }, required: [] },
  },
  required: ['version', 'entries'],
  additionalProperties: false,
} as unknown as JSONSchemaType<CardAttemptsDocument>

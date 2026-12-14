import type { JSONSchemaType } from 'ajv'
import { CRITERION_STATUSES, VERIFY_METHODS } from '../acceptance/consts.js'
import { RUN_GATE_VERDICTS } from '../outcome/consts.js'
import { BuiltInventorySchema, UnavailabilitySchema, UsageSummarySchema } from '../outcome/schemas.js'
import { CRITERION_RESULT_STATUSES, RUN_SLICE_STATUSES, TEST_METHOD_STATUSES } from './consts.js'
import type { RunReportDocument, TestReportDocument } from './types.js'

/**
 * The report documents, as they are STORED — record-element schemas: hand-written and cast, every
 * optional key nullable with its type. Written by the engine only; a person reads them.
 */

const count = { type: 'integer', minimum: 0 } as const

/** The `test-report` slot's body (`TEST_REPORT_VERSION`). */
export const TestReportDocumentSchema = {
  type: 'object',
  title: 'TestReportDocument',
  description: 'The last run of each verification method of a card, criterion by criterion',
  properties: {
    version: { type: 'integer', minimum: 1 },
    methods: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          method: { type: 'string', enum: [...VERIFY_METHODS] },
          runId: { type: 'string', minLength: 1 },
          at: { type: 'string', minLength: 1 },
          status: { type: 'string', enum: [...TEST_METHOD_STATUSES] },
          passed: count,
          failed: count,
          skipped: count,
          reportRef: { type: 'string', nullable: true },
          criteria: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                criterion: { type: 'string', minLength: 1 },
                status: { type: 'string', enum: [...CRITERION_RESULT_STATUSES] },
                tests: { type: 'array', items: { type: 'string' } },
                message: { type: 'string', nullable: true },
              },
              required: ['criterion', 'status', 'tests'],
              additionalProperties: false,
            },
          },
        },
        required: ['method', 'runId', 'at', 'status', 'passed', 'failed', 'skipped', 'criteria'],
        additionalProperties: false,
      },
    },
  },
  required: ['version', 'methods'],
  additionalProperties: false,
} as unknown as JSONSchemaType<TestReportDocument>

const criterionStatus = { type: 'string', enum: [...CRITERION_STATUSES] } as const

/** The `run-report` slot's body (`RUN_REPORT_VERSION`). */
export const RunReportDocumentSchema = {
  type: 'object',
  title: 'RunReportDocument',
  description: 'What the last build run of a card did: its gate, slices, criteria changes, unavailability and usage',
  properties: {
    version: { type: 'integer', minimum: 1 },
    runId: { type: 'string', minLength: 1 },
    at: { type: 'string', minLength: 1 },
    gate: { type: 'string', enum: [...RUN_GATE_VERDICTS] },
    slices: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          key: { type: 'string', minLength: 1 },
          card: { type: 'string', nullable: true },
          flow: { type: 'string', nullable: true },
          status: { type: 'string', enum: [...RUN_SLICE_STATUSES] },
          reason: { type: 'string', nullable: true },
          rounds: { type: 'integer', minimum: 0, nullable: true },
        },
        required: ['key', 'status'],
        additionalProperties: false,
      },
    },
    criteria: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          criterion: { type: 'string', minLength: 1 },
          card: { type: 'string', nullable: true },
          from: criterionStatus,
          to: criterionStatus,
        },
        required: ['criterion', 'from', 'to'],
        additionalProperties: false,
      },
    },
    unavailable: { type: 'array', items: UnavailabilitySchema },
    built: { ...BuiltInventorySchema, nullable: true },
    removed: { type: 'array', items: { type: 'string' }, nullable: true },
    usage: UsageSummarySchema,
  },
  required: ['version', 'runId', 'at', 'gate', 'slices', 'criteria', 'unavailable', 'usage'],
  additionalProperties: false,
} as unknown as JSONSchemaType<RunReportDocument>

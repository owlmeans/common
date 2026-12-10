import type { JSONSchemaType } from 'ajv'
import { VOICE_LANGUAGE_MAX_LENGTH, VOICE_SCOPE_MAX_LENGTH } from './consts.js'
import type { VoiceOptions, VoiceTranscribeQuery, VoiceTranscript, VoiceUsage } from './types.js'

/** A transcribe query. Numbers arrive as query strings — the server coerces them. */
export const VoiceTranscribeQuerySchema: JSONSchemaType<VoiceTranscribeQuery> = {
  type: 'object',
  properties: {
    seconds: { type: 'number', minimum: 0, maximum: 86_400, nullable: true },
    language: {
      type: 'string', minLength: 2, maxLength: VOICE_LANGUAGE_MAX_LENGTH,
      pattern: '^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})*$', nullable: true,
    },
    scope: { type: 'string', minLength: 1, maxLength: VOICE_SCOPE_MAX_LENGTH, nullable: true },
  },
  required: [],
  additionalProperties: false,
}

export const VoiceTranscriptSchema: JSONSchemaType<VoiceTranscript> = {
  type: 'object',
  properties: {
    text: { type: 'string' },
    seconds: { type: 'number', minimum: 0 },
    language: { type: 'string', maxLength: VOICE_LANGUAGE_MAX_LENGTH, nullable: true },
  },
  required: ['text', 'seconds'],
  additionalProperties: false,
}

export const VoiceOptionsSchema: JSONSchemaType<VoiceOptions> = {
  type: 'object',
  properties: {
    enabled: { type: 'boolean' },
    maxSeconds: { type: 'integer', minimum: 1 },
    maxBytes: { type: 'integer', minimum: 1 },
    types: { type: 'array', items: { type: 'string', minLength: 1, maxLength: 255 } },
  },
  required: ['enabled', 'maxSeconds', 'maxBytes', 'types'],
  additionalProperties: false,
}

export const VoiceUsageSchema: JSONSchemaType<VoiceUsage> = {
  type: 'object',
  properties: {
    seconds: { type: 'number', minimum: 0, nullable: true },
    inputTokens: { type: 'integer', minimum: 0, nullable: true },
    outputTokens: { type: 'integer', minimum: 0, nullable: true },
    audioTokens: { type: 'integer', minimum: 0, nullable: true },
  },
  required: [],
  additionalProperties: false,
}

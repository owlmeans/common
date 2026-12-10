import type { JSONSchemaType } from 'ajv'
import {
  VOICE_LANGUAGE_MAX_LENGTH, VOICE_LIVE_CODE_MAX_LENGTH, VOICE_LIVE_MAX_FRAME_BYTES, VOICE_SCOPE_MAX_LENGTH,
} from './consts.js'
import type {
  VoiceLiveAudio, VoiceLiveCancel, VoiceLiveDelta, VoiceLiveDone, VoiceLiveFailure, VoiceLiveReady, VoiceLiveStart,
  VoiceLiveStop, VoiceOptions, VoiceTranscribeQuery, VoiceTranscript, VoiceUsage,
} from './types.js'

/** A BCP 47 language tag, as far as a hint needs it. */
const LANGUAGE_PATTERN = '^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})*$'

/** Canonical base64 — whole quanta, padding only at the end. */
const BASE64_PATTERN = '^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$'

/** A transcribe query. Numbers arrive as query strings — the server coerces them. */
export const VoiceTranscribeQuerySchema: JSONSchemaType<VoiceTranscribeQuery> = {
  type: 'object',
  properties: {
    seconds: { type: 'number', minimum: 0, maximum: 86_400, nullable: true },
    language: {
      type: 'string', minLength: 2, maxLength: VOICE_LANGUAGE_MAX_LENGTH,
      pattern: LANGUAGE_PATTERN, nullable: true,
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
    live: { type: 'boolean', nullable: true },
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

/** `start` — the hints of a live session; nothing else. */
export const VoiceLiveStartSchema: JSONSchemaType<VoiceLiveStart> = {
  type: 'object',
  properties: {
    language: {
      type: 'string', minLength: 2, maxLength: VOICE_LANGUAGE_MAX_LENGTH, pattern: LANGUAGE_PATTERN, nullable: true,
    },
    scope: { type: 'string', minLength: 1, maxLength: VOICE_SCOPE_MAX_LENGTH, nullable: true },
  },
  required: [],
  additionalProperties: false,
}

/** `audio` — canonical base64 of 2 to `VOICE_LIVE_MAX_FRAME_BYTES` bytes. */
export const VoiceLiveAudioSchema: JSONSchemaType<VoiceLiveAudio> = {
  type: 'object',
  properties: {
    audio: {
      type: 'string', minLength: 4, maxLength: Math.ceil(VOICE_LIVE_MAX_FRAME_BYTES / 3) * 4, pattern: BASE64_PATTERN,
    },
  },
  required: ['audio'],
  additionalProperties: false,
}

/**
 * `stop` — carries nothing; any object passes (a frame sent without a payload arrives as its own
 * payload in `@owlmeans/socket`).
 */
export const VoiceLiveStopSchema: JSONSchemaType<VoiceLiveStop> = {
  type: 'object', properties: {}, required: [], additionalProperties: true,
}

/** `cancel` — carries nothing; any object passes. */
export const VoiceLiveCancelSchema: JSONSchemaType<VoiceLiveCancel> = {
  type: 'object', properties: {}, required: [], additionalProperties: true,
}

export const VoiceLiveReadySchema: JSONSchemaType<VoiceLiveReady> = {
  type: 'object',
  properties: { maxSeconds: { type: 'number', exclusiveMinimum: 0 } },
  required: ['maxSeconds'],
  additionalProperties: false,
}

export const VoiceLiveDeltaSchema: JSONSchemaType<VoiceLiveDelta> = {
  type: 'object',
  properties: { text: { type: 'string' } },
  required: ['text'],
  additionalProperties: false,
}

export const VoiceLiveDoneSchema: JSONSchemaType<VoiceLiveDone> = {
  type: 'object',
  properties: { text: { type: 'string' }, seconds: { type: 'number', minimum: 0 } },
  required: ['text', 'seconds'],
  additionalProperties: false,
}

export const VoiceLiveFailureSchema: JSONSchemaType<VoiceLiveFailure> = {
  type: 'object',
  properties: {
    status: { type: 'integer', minimum: 400, maximum: 599 },
    code: { type: 'string', minLength: 1, maxLength: VOICE_LIVE_CODE_MAX_LENGTH },
  },
  required: ['status', 'code'],
  additionalProperties: false,
}

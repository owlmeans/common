import type { VoiceLimits } from './types.js'

/** The alias prefix of the voice protocol tree (`voice:options`, `voice:transcribe`). */
export const DEFAULT_VOICE_ALIAS = 'voice'

/** 10 MiB, five minutes, and at least 256 bytes — a shorter body cannot hold speech. */
export const VOICE_LIMITS: Readonly<VoiceLimits> = Object.freeze({
  maxBytes: 10 * 1024 * 1024,
  maxSeconds: 300,
  minBytes: 256,
})

/** The base media types a recording may be sent as — what browsers record and transcription services read. */
export const VOICE_AUDIO_TYPES: readonly string[] = Object.freeze([
  'audio/webm',
  'audio/ogg',
  'audio/mp4',
  'audio/x-m4a',
  'audio/mpeg',
  'audio/wav',
  'audio/x-wav',
  'audio/wave',
  'audio/flac',
])

/** The file extension each accepted base type travels under — a transcription service reads the format from it. */
export const VOICE_TYPE_EXTENSIONS: Readonly<Record<string, string>> = Object.freeze({
  'audio/webm': 'webm',
  'audio/ogg': 'ogg',
  'audio/mp4': 'mp4',
  'audio/x-m4a': 'm4a',
  'audio/mpeg': 'mp3',
  'audio/wav': 'wav',
  'audio/x-wav': 'wav',
  'audio/wave': 'wav',
  'audio/flac': 'flac',
})

/** The base name of a recording's file (`voice.webm`). */
export const VOICE_FILE_BASENAME = 'voice'

/**
 * The highest bitrate a recording is assumed to have, in bits per second. Its bytes divided by it
 * give the shortest duration the recording can have — the size floor a client's own measure is
 * checked against.
 */
export const VOICE_MAX_BITRATE = 256_000

/** Seconds a measured duration may exceed `maxSeconds` by — the auto-stop lands a little late. */
export const VOICE_SECONDS_TOLERANCE = 2

/** The longest language hint (a BCP 47 tag) a query carries. */
export const VOICE_LANGUAGE_MAX_LENGTH = 35

/** The longest attribution scope a query carries. */
export const VOICE_SCOPE_MAX_LENGTH = 128

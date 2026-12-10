import type { VoiceLimits, VoiceLiveFormat } from './types.js'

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

/** The path segment of the live socket route (`<path>/live`). */
export const VOICE_LIVE_PATH = '/live'

/**
 * The audio a live session streams: raw mono PCM, 16-bit little-endian, at 24 kHz — the one format
 * realtime transcription takes.
 */
export const VOICE_LIVE_FORMAT: Readonly<VoiceLiveFormat> = Object.freeze({
  type: 'audio/pcm',
  rate: 24_000,
  channels: 1,
  bits: 16,
})

/** One second of live audio, in bytes (rate × channels × bits / 8) — the metering unit of a live session. */
export const VOICE_LIVE_BYTES_PER_SECOND = 48_000

/** One audio frame of a live session, in milliseconds (4800 bytes). */
export const VOICE_LIVE_CHUNK_MS = 100

/** The largest audio frame a live session takes, in bytes — one second. */
export const VOICE_LIVE_MAX_FRAME_BYTES = 48_000

/** No audio for this long ends a live session as if the client had stopped it, in milliseconds. */
export const VOICE_LIVE_IDLE_MS = 15_000

/** The longest code a live failure frame carries. */
export const VOICE_LIVE_CODE_MAX_LENGTH = 256

/**
 * The frames of a live session — socket events of the `live` route. The client sends `start`,
 * `audio`, `stop` and `cancel`; the server answers `ready`, `delta`, `done` and `error`.
 */
export enum VoiceLiveMessage {
  /** Client: open a session (`VoiceLiveStart`). */
  Start = 'start',
  /** Client: one frame of PCM audio (`VoiceLiveAudio`). */
  Audio = 'audio',
  /** Client: the speech ended — transcribe what was sent and answer `done`. */
  Stop = 'stop',
  /** Client: drop the session without a transcript. */
  Cancel = 'cancel',
  /** Server: the session is open, audio may flow (`VoiceLiveReady`). */
  Ready = 'ready',
  /** Server: a piece of recognized text while audio flows (`VoiceLiveDelta`) — the client accumulates. */
  Delta = 'delta',
  /** Server: the final transcript and the billed seconds (`VoiceLiveDone`); the session is over. */
  Done = 'done',
  /** Server: the session failed or was refused (`VoiceLiveFailure`); the socket stays open. */
  Error = 'error',
}

import type { VoiceFailureKind } from './consts.js'

/** A finished recording, ready to send. */
export interface VoiceRecording {
  /** The audio, joined from the recorder's chunks. */
  blob: Blob
  /** The recorder's actual media type (`audio/webm;codecs=opus`). */
  type: string
  /** The measured duration, in seconds. */
  seconds: number
  /** The size, in bytes. */
  bytes: number
}

/** How a recording starts. */
export interface VoiceRecorderStartOptions {
  /** The longest recording the caller will take, in seconds (the recorder may stop itself there). */
  maxSeconds?: number
}

/**
 * The microphone of a platform — a browser's `MediaRecorder` (`@owlmeans/web-voice`), a native
 * module. One recording at a time.
 */
export interface VoiceRecorder {
  /** Whether this platform can record at all. */
  supported: () => boolean
  /** Ask for the microphone and start recording. A refusal throws (a `DOMException` in a browser). */
  start: (options?: VoiceRecorderStartOptions) => Promise<void>
  /** Stop and hand the recording over; the microphone is released. */
  stop: () => Promise<VoiceRecording>
  /** Stop and discard; the microphone is released. Safe to call at any time, more than once. */
  cancel: () => void
  /** The current input level, `0…1`. */
  level: () => number
  /** Milliseconds recorded so far. */
  elapsedMs: () => number
  /** Whether a recording runs. */
  readonly recording: boolean
}

/**
 * The microphone of a platform as a live stream — a browser's `AudioWorklet` (`@owlmeans/web-voice`),
 * a native module: mono PCM16 little-endian at 24 kHz (`VOICE_LIVE_FORMAT`), in frames of about
 * `VOICE_LIVE_CHUNK_MS`. One stream at a time.
 */
export interface VoiceStreamer {
  /** Whether this platform can stream the microphone at all; absent = yes. */
  supported?: () => boolean
  /** Ask for the microphone and stream it into `onChunk`. A refusal throws (a `DOMException` in a browser). */
  start: (onChunk: (pcm: Uint8Array) => void) => Promise<void>
  /** Stop: the last partial frame goes to `onChunk`, then the microphone is released. */
  stop: () => Promise<void>
  /** Stop and discard; the microphone is released. Safe to call at any time, more than once. */
  cancel: () => void
  /** The current input level, `0…1`. */
  level: () => number
  /** Milliseconds streamed so far; absent = the dictation measures it. */
  elapsedMs?: () => number
}

/** Why a dictation failed: the kind a UI phrases, the HTTP status when a server answered, the error itself. */
export interface VoiceFailure {
  kind: VoiceFailureKind
  status?: number
  error: unknown
}

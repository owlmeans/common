/** Where a dictation stands. */
export enum VoiceDictationState {
  /** Nothing happens; the control offers to start. */
  Idle = 'idle',
  /** Admission and the microphone are being asked for. */
  Arming = 'arming',
  /** The microphone records. */
  Recording = 'recording',
  /** The recording is sent and transcribed. */
  Transcribing = 'transcribing',
}

/** Why a dictation ended without text — what a UI phrases. */
export enum VoiceFailureKind {
  /** The person or the browser refused the microphone. */
  Denied = 'denied',
  /** No microphone, or none matching the constraints. */
  NoMicrophone = 'no-microphone',
  /** The microphone is held by another application or failed to start. */
  Busy = 'busy',
  /** Recording or this audio type is not supported here. */
  Unsupported = 'unsupported',
  /** Longer or larger than the service takes. */
  TooLong = 'too-long',
  /** Nothing was recorded, or nothing was recognized. */
  Empty = 'empty',
  /** The application refused it — a balance (402) or a consent (428) the person must act on. */
  Refused = 'refused',
  /** Transcription is off on the service. */
  Unavailable = 'unavailable',
  /** Anything else: the provider, the network. */
  Failed = 'failed',
}

/** How often a recording dictation reads the elapsed time and the level, in milliseconds. */
export const VOICE_DICTATION_TICK_MS = 100

/** DOM exception names (getUserMedia, MediaRecorder) and the failure each means. */
export const VOICE_DEVICE_FAILURES: Readonly<Record<string, VoiceFailureKind>> = Object.freeze({
  NotAllowedError: VoiceFailureKind.Denied,
  SecurityError: VoiceFailureKind.Denied,
  NotFoundError: VoiceFailureKind.NoMicrophone,
  OverconstrainedError: VoiceFailureKind.NoMicrophone,
  NotReadableError: VoiceFailureKind.Busy,
  AbortError: VoiceFailureKind.Busy,
  NotSupportedError: VoiceFailureKind.Unsupported,
})

/** HTTP statuses of a transcription and the failure each means; any other status is `failed`. */
export const VOICE_STATUS_FAILURES: Readonly<Record<number, VoiceFailureKind>> = Object.freeze({
  400: VoiceFailureKind.Empty,
  402: VoiceFailureKind.Refused,
  413: VoiceFailureKind.TooLong,
  415: VoiceFailureKind.Unsupported,
  428: VoiceFailureKind.Refused,
  503: VoiceFailureKind.Unavailable,
})

/** How long opening a live session may take — the socket, its authentication and `ready`, in milliseconds. */
export const VOICE_LIVE_READY_TIMEOUT_MS = 15_000

/** How long a stopped live session may take to answer `done`, in milliseconds. */
export const VOICE_LIVE_DONE_TIMEOUT_MS = 30_000

/** The code of a live session whose socket closed before it answered. */
export const VOICE_LIVE_CLOSED = 'voice:live:closed'

/** The code of a live session that did not answer in time. */
export const VOICE_LIVE_TIMEOUT = 'voice:live:timeout'

/** The code a cancelled live session's result rejects with. */
export const VOICE_LIVE_CANCELLED = 'voice:live:cancelled'

/** The ceilings one recording is held to. */
export interface VoiceLimits {
  /** The largest body the transcribe route takes, in bytes — 413 past it. */
  maxBytes: number
  /** The longest recording, in seconds — longer is refused before any provider call. */
  maxSeconds: number
  /** The smallest body that can hold speech, in bytes — a shorter one is an empty recording (400). */
  minBytes: number
}

/** What a client reads before it offers dictation (`options`). */
export interface VoiceOptions {
  /** Whether the service transcribes at all — a provider is registered, configured and allowed. */
  enabled: boolean
  /** The longest recording the service takes, in seconds: the client's auto-stop. */
  maxSeconds: number
  /** The largest body the service takes, in bytes. */
  maxBytes: number
  /** The base media types the service accepts (`audio/webm`, `audio/ogg`, …). */
  types: string[]
  /**
   * Whether dictation streams live (the `live` socket route) for this caller: the application allows
   * it and a live provider is ready. Absent when the service has no live provider at all.
   */
  live?: boolean
}

/** The query of a transcribe request — the body is the recording itself. */
export interface VoiceTranscribeQuery {
  /** The duration the client measured, in seconds. The server holds it against the size floor. */
  seconds?: number
  /** A language hint (`en`, `pl`, `pt-BR`); absent = the provider detects it. */
  language?: string
  /** Opaque attribution an application reads in its hooks (a project id); never interpreted here. */
  scope?: string
}

/** What a transcription answers. */
export interface VoiceTranscript {
  /** The recognized text, trimmed; empty when nothing was said. */
  text: string
  /** The seconds the transcription is billed by. */
  seconds: number
  /** The language the provider reported. */
  language?: string
}

/** What a provider reports it spent — duration or tokens, whichever its model is priced by. */
export interface VoiceUsage {
  /** Audio seconds, when the provider bills by duration. */
  seconds?: number
  /** Input tokens, when the provider bills by tokens. */
  inputTokens?: number
  /** Output tokens, when the provider bills by tokens. */
  outputTokens?: number
  /** The audio share of the input tokens. */
  audioTokens?: number
}

/** The audio format of a live session (`VOICE_LIVE_FORMAT`). */
export interface VoiceLiveFormat {
  /** `audio/pcm` — raw samples, no container. */
  type: string
  /** Samples per second: 24 000. */
  rate: number
  /** Mono: 1. */
  channels: number
  /** Bits per sample, little-endian signed: 16. */
  bits: number
}

/** `start` — opens a live session on the socket. */
export interface VoiceLiveStart {
  /** A language hint (`en`, `pl`, `pt-BR`); absent = the provider detects it. */
  language?: string
  /** Opaque attribution an application reads in its hooks (a project id); never interpreted here. */
  scope?: string
}

/** `audio` — one frame of the session's audio. */
export interface VoiceLiveAudio {
  /** Base64 of mono PCM16 little-endian samples at 24 kHz — an even, non-zero byte count. */
  audio: string
}

/** `stop` — the speech ended: transcribe what was sent. Carries nothing. */
export interface VoiceLiveStop {}

/** `cancel` — drop the session without a transcript. Carries nothing. */
export interface VoiceLiveCancel {}

/** `ready` — the session is open and takes audio. */
export interface VoiceLiveReady {
  /** The longest session, in seconds of audio: the server stops forwarding and finishes there. */
  maxSeconds: number
}

/** `delta` — a piece of recognized text, to append to what came before. */
export interface VoiceLiveDelta {
  text: string
}

/** `done` — the session's final transcript; the session is over. */
export interface VoiceLiveDone {
  /** The recognized text, trimmed; empty when nothing was said. */
  text: string
  /** The seconds the session is billed by; 0 when no audio was sent. */
  seconds: number
}

/** `error` — the session failed or was refused; the socket stays open for another `start`. */
export interface VoiceLiveFailure {
  /** The HTTP status the transcribe route would answer for the same refusal (400, 402, 413, 415, 428, 502, 503 …). */
  status: number
  /** The refusal's marker (`voice:unavailable:disabled`, an application's `out-of-tokens:…`); never a provider's message. */
  code: string
}

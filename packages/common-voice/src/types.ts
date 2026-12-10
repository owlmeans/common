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

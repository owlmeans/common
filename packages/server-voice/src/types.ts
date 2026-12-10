import type { VoiceUsage } from '@owlmeans/common-voice'
import type { InitializedService } from '@owlmeans/context'

/** One recording, read whole, as a provider receives it. */
export interface VoiceAudio {
  /** The recording's bytes — handed to the provider, never to a log. */
  bytes: Uint8Array
  /** Its base media type (`audio/webm`). */
  type: string
  /** The file name it travels under, with the extension a service reads the format from (`voice.webm`). */
  filename: string
  /** The duration the client measured, in seconds. */
  seconds?: number
}

/** How one transcription is asked for. */
export interface VoiceProviderOptions {
  /** The model; absent = the provider's default. */
  model?: string
  /** A language hint (`en`); absent = the provider detects it. */
  language?: string
  /** Free text that steers recognition (previous context, spelling). */
  prompt?: string
  /** Words the recognition should favour (product names, terms). */
  keywords?: string[]
  /** Aborts the provider call. */
  signal?: AbortSignal
}

/** What a provider answers. */
export interface VoiceProviderResult {
  /** The recognized text, as the provider returned it. */
  text: string
  /** The model that transcribed it. */
  model: string
  /** The language the provider reported. */
  language?: string
  /** What the provider reports it spent — duration or tokens. */
  usage: VoiceUsage
}

/**
 * One transcription service, plugged into the voice host. A provider package builds it (bound to the
 * context it reads its settings from) and registers it with `appendVoiceService(ctx).register(…)`.
 */
export interface VoiceProvider {
  /** The id the host keeps the provider by; registering the same id again replaces it. */
  readonly id: string
  /** Transcribe one recording. A refusal throws (a `VoiceError`, or anything the host wraps as `VoiceProviderError`). */
  transcribe: (audio: VoiceAudio, options: VoiceProviderOptions) => Promise<VoiceProviderResult>
  /** Run once while the context initializes. A throw fails the context's start. */
  init?: () => Promise<void>
  /** Prove the provider can transcribe without spending anything. Throws when it cannot. */
  verify?: () => Promise<true>
  /** `false` while the provider is not configured (no key): dictation is then reported off. */
  ready?: () => boolean
}

/** How a live session is opened. */
export interface VoiceLiveOpenOptions {
  /** The model; absent = the provider's default. */
  model?: string
  /** A language hint (`en`); absent = the provider detects it. */
  language?: string
  /** Words the recognition should favour (product names, terms). */
  keywords?: string[]
  /** Aborts the opening (the client went away meanwhile); after it opened, cancels the session. */
  signal?: AbortSignal
}

/**
 * One open live session with a provider: PCM in (`VOICE_LIVE_FORMAT`), pieces of text out while it
 * flows, the transcript at the end. Used by one handler, from one socket, until `finish` or `cancel`.
 */
export interface VoiceLiveSession {
  /** The model the session transcribes with — what a session cancelled before `finish` is settled under. */
  readonly model?: string
  /** Forward one frame of mono PCM16 little-endian audio at 24 kHz (an even byte count) — never logged. */
  append: (pcm: Uint8Array) => void
  /** Called with every piece of recognized text, in order, while audio flows. */
  onDelta: (listener: (text: string) => void) => void
  /**
   * Called once when the provider fails while audio flows (its connection broke, it refused the
   * stream). The handler answers a 502 at once and settles nothing. Optional: without it a failure
   * surfaces at `finish`.
   */
  onFailure?: (listener: (error: Error) => void) => void
  /** End the audio and answer the transcript and the usage. A provider with no audio answers empty text. */
  finish: () => Promise<VoiceProviderResult>
  /** Drop the session without a transcript. Safe to call at any time, more than once. */
  cancel: () => void
}

/**
 * One live transcription service, plugged into the voice host beside the recording providers. A
 * provider package builds it (bound to the context it reads its settings from) and registers it with
 * `appendVoiceService(ctx).registerLive(…)`.
 */
export interface VoiceLiveProvider {
  /** The id the host keeps the live provider by; registering the same id again replaces it. */
  readonly id: string
  /** Open one session. A refusal throws (a `VoiceError`, or anything the handler wraps as `VoiceProviderError`). */
  open: (options: VoiceLiveOpenOptions) => Promise<VoiceLiveSession>
  /** `false` while the provider is not configured (no key): live dictation is then reported off. */
  ready?: () => boolean
}

/** A transcription asked of the host: the provider's options, plus which provider (default the active one). */
export interface VoiceTranscribeOptions extends VoiceProviderOptions {
  /** The id of a registered provider; absent = the active one. */
  provider?: string
}

/**
 * The voice host of a context: the registered providers by id, the active one (the most recently
 * registered) and `transcribe` dispatching to it. Reached with `appendVoiceService(ctx)` /
 * `voiceServiceOf(ctx)`.
 */
export interface VoiceService extends InitializedService {
  /** Add a provider (replacing one of the same id) and make it the active one. */
  register: (provider: VoiceProvider) => void
  /** A registered provider by id, or `null`. */
  get: (id: string) => VoiceProvider | null
  /** Every registered provider, in registration order. */
  list: () => VoiceProvider[]
  /** The most recently registered provider, or `null` while none is. */
  active: () => VoiceProvider | null
  /** Whether the provider (by id, else the active one) is registered and configured. */
  available: (id?: string) => boolean
  /**
   * Transcribe with the named provider, else the active one. `VoiceUnavailableError` when there is
   * none or it is not configured; the provider's own failure is thrown as it is.
   */
  transcribe: (audio: VoiceAudio, options?: VoiceTranscribeOptions) => Promise<VoiceProviderResult>
  /** Add a live provider (replacing one of the same id) and make it the active live one. */
  registerLive: (provider: VoiceLiveProvider) => void
  /** A registered live provider by id, or `null`. */
  getLive: (id: string) => VoiceLiveProvider | null
  /** The most recently registered live provider, or `null` while none is. */
  activeLive: () => VoiceLiveProvider | null
  /** Whether the live provider (by id, else the active live one) is registered and configured. */
  liveAvailable: (id?: string) => boolean
}

/** What one transcription cost and produced — what an application settles (bills) by. */
export interface VoiceOutcome {
  /** The provider that transcribed it. */
  provider: string
  /** The model that transcribed it. */
  model: string
  /** The billed seconds: the provider's duration when it reports one, else the measured one clamped to `[1, maxSeconds]`. */
  seconds: number
  /** What the provider reported it spent. */
  usage: VoiceUsage
  /** The recording's size in bytes. */
  bytes: number
  /** The recording's base media type. */
  type: string
  /** Nothing was recognized — the provider was still paid. */
  empty: boolean
}

/** The static provider's answer — for tests and local development. */
export interface StaticVoiceProviderOptions {
  /** The provider id; default `static`. */
  id?: string
  /** The text every transcription answers. */
  text: string
  /** The duration it reports; absent = no usage reported (the host's own measure bills). */
  seconds?: number
  /** The model it reports; default `static`. */
  model?: string
  /** The language it reports. */
  language?: string
}

/** One call the static provider received. */
export interface StaticVoiceCall {
  audio: VoiceAudio
  options: VoiceProviderOptions
}

/** The static provider: answers the configured text and keeps every call for inspection. */
export interface StaticVoiceProvider extends VoiceProvider {
  /** The calls received since the provider was made (use in tests). */
  readonly calls: StaticVoiceCall[]
}

/** The static live provider's answer — for tests and local development. */
export interface StaticVoiceLiveProviderOptions {
  /** The provider id; default `static`. */
  id?: string
  /** The text `finish` answers. */
  text: string
  /** Pieces of text sent as deltas, one per appended frame, in order. */
  deltas?: string[]
  /** The duration it reports; absent = no usage reported (the handler's own metering bills). */
  seconds?: number
  /** The model it reports; default `static`. */
  model?: string
  /** The language it reports. */
  language?: string
  /**
   * Fail on purpose: `open` throws, `stream` reports a failure through `onFailure` at the first
   * appended frame, `finish` throws.
   */
  fail?: 'open' | 'stream' | 'finish'
}

/** One session the static live provider opened. */
export interface StaticVoiceLiveCall {
  options: VoiceLiveOpenOptions
  /** Bytes appended. */
  bytes: number
  /** Frames appended. */
  frames: number
  finished: boolean
  cancelled: boolean
}

/** The static live provider: answers the configured text and keeps every session for inspection. */
export interface StaticVoiceLiveProvider extends VoiceLiveProvider {
  /** The sessions opened since the provider was made (use in tests). */
  readonly sessions: StaticVoiceLiveCall[]
}

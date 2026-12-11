import type { VoiceTranscript } from '@owlmeans/common-voice'
import type { Connection } from '@owlmeans/socket'

/** How one live session is opened. */
export interface VoiceLiveChannelOptions {
  /** Opaque attribution the service's hooks read (a project id). */
  scope?: string
  /** A language hint; absent = the provider detects it. */
  language?: string
  /** Every piece of recognized text, in order, while audio flows — the caller accumulates them. */
  onDelta: (text: string) => void
}

/** One open live session: audio in, the transcript out. */
export interface VoiceLiveChannel {
  /** The longest session the service takes, in seconds of audio (`ready`). */
  readonly maxSeconds: number
  /** Send one frame of mono PCM16 little-endian audio at 24 kHz; dropped once the session stops or ends. */
  send: (pcm: Uint8Array) => void
  /** The speech ended: answers the final transcript (`done`), or rejects with the session's failure. */
  stop: () => Promise<VoiceTranscript>
  /** Drop the session without a transcript and close the socket. Safe at any time, more than once. */
  cancel: () => void
  /**
   * Settles when the session ends for any reason — `done` (also when the service finished it by
   * itself at its ceiling or after silence), an `error` frame, the socket closing, `cancel`.
   */
  readonly result: Promise<VoiceTranscript>
}

/** How the live client reaches the socket. */
export interface VoiceLiveClientOptions {
  /**
   * Open the socket of the tree's `live` route. Default: `@owlmeans/client-socket`'s `ws` on the
   * client-bound protocol, without reconnection (a reopened socket is a new session) and detached
   * (`track: false`): the shared socket status never sees it, so a refused or ended session never puts
   * a "connection lost" prompt up.
   */
  connect?: () => Promise<Connection>
  /**
   * Runs once the socket is open, before `start` — an application's in-band authentication
   * (`connection.auth(AuthenticationStage.Authenticate, { token })`). A refusal throws.
   */
  authenticate?: (connection: Connection) => Promise<void>
  /** The opening's deadline in milliseconds; default `VOICE_LIVE_READY_TIMEOUT_MS`. */
  readyTimeoutMs?: number
  /** How long `stop` waits for `done`, in milliseconds; default `VOICE_LIVE_DONE_TIMEOUT_MS`. */
  doneTimeoutMs?: number
}

/** Live dictation over the tree's `live` socket — in a browser, a native app or a Bun process. */
export interface VoiceLiveClient {
  /**
   * Open a session: the socket, its authentication, `start`, then `ready`. A refusal (`error` frame)
   * rejects with a `VoiceLiveError` carrying the frame's status, so `voiceFailureHelper` classifies it
   * like the transcribe route's answer.
   */
  open: (options: VoiceLiveChannelOptions) => Promise<VoiceLiveChannel>
}

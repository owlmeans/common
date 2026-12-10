import type { VoiceLiveMessage } from '@owlmeans/common-voice'
import type { BasicConfig, BasicContext } from '@owlmeans/context'
import type { AbstractRequest } from '@owlmeans/entrypoint'
import type { VoiceLiveHandlerHooks } from '../../live/types.js'
import type { VoiceLiveSession, VoiceService } from '../../types.js'

/** What the relay of one socket works with. */
export interface VoiceLiveRelayDeps<A, C extends BasicContext<BasicConfig>> {
  hooks: VoiceLiveHandlerHooks<A, C>
  context: C
  /** The socket's request — the object the hooks (and an in-band authentication) see. */
  request: AbstractRequest
  /** The voice host, or `null` when the context has none. */
  host: () => VoiceService | null
  /** The longest session, in seconds of audio. */
  maxSeconds: number
  /** No audio for this long finishes the session, in milliseconds. */
  idleMs: number
  /** Send one frame to the client. */
  send: (event: VoiceLiveMessage, payload: unknown) => Promise<void>
}

/**
 * The live sessions of one socket, one at a time. Every inbound frame is queued and handled in the
 * order it arrived; nothing here throws back at the socket.
 */
export interface VoiceLiveRelay {
  /** `start`: check, admit, open the provider, answer `ready` — or an `error` frame. */
  start: (payload: unknown) => void
  /** `audio`: meter and forward one frame; at the ceiling the session finishes. */
  audio: (payload: unknown) => void
  /** `stop`: finish the session, settle it and answer `done`. */
  stop: () => void
  /** `cancel`: drop the session; audio the provider already received (≥ 1 s) is settled. */
  cancel: () => void
  /** The socket closed: a pending opening is aborted and the session dropped like `cancel`. */
  close: () => void
}

/** One running session of the relay. */
export interface VoiceLiveRun<A> {
  session: VoiceLiveSession
  provider: string
  /** The model a session that never finished is settled under. */
  model: string
  admission: A
  /** Bytes forwarded to the provider — the metering. */
  bytes: number
  idle: ReturnType<typeof setTimeout> | null
  /** Finished, cancelled or failed: nothing more is forwarded, settled or sent for it. */
  ended: boolean
}

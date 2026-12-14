import type { BinaryBody, EntrypointProtocol, EntrypointTree, OpenRequest, OpenValue } from '@owlmeans/entrypoint'
import type { RouteParent } from '@owlmeans/route'
import type { VoiceOptions, VoiceTranscribeQuery, VoiceTranscript } from '../types.js'

export interface VoiceProtocolOptions {
  /** The alias prefix of every route (`<alias>:transcribe` …). Default `voice`; two trees in one context need two. */
  alias?: string
  /** The route this tree mounts under — its guards and gate are inherited. */
  parent?: RouteParent
  /** The segment the tree contributes under `parent` (or at the root), e.g. `/voice`. */
  path: string
  /** The service the routes answer on (a remote service a client calls). */
  service?: string
  /** Guards of a tree without a `parent`; a tree with a parent inherits the parent's. */
  guards?: string | readonly string[]
  /** A gate of a tree without a `parent`. */
  gate?: { alias: string, params?: string | readonly string[] }
  /** The transcribe route's ceiling on one recording's bytes — 413 past it. Default `VOICE_LIMITS.maxBytes`. */
  maxBytes?: number
  /** Content types the transcribe route accepts — 415 for any other. Default `VOICE_AUDIO_TYPES`. */
  types?: string[]
  /**
   * The socket base the `live` route hangs under, at `<path>/live`, inheriting THAT base's guards —
   * for an application whose sockets authenticate in-band under an unguarded base (a browser cannot
   * send an `Authorization` header on a WebSocket upgrade). Absent: `live` is `/live` under the voice
   * base and inherits its guards and gate.
   */
  socketBase?: RouteParent
}

/**
 * The voice surface, mountable under any parent:
 *
 * | Member | Route |
 * |---|---|
 * | `options` | GET `<path>` — answers `VoiceOptions` |
 * | `transcribe` | POST `<path>/transcribe?seconds=…&language=…&scope=…`, the recording as the raw body (`streamBody`) |
 * | `live` | socket `<path>/live` (or `<socketBase>/<path>/live`) — a live session in `VoiceLiveMessage` events |
 */
export interface VoiceProtocols extends EntrypointTree {
  readonly base: EntrypointProtocol<OpenRequest, OpenValue>
  readonly options: EntrypointProtocol<{}, VoiceOptions>
  readonly transcribe: EntrypointProtocol<{ query: VoiceTranscribeQuery, body: BinaryBody }, VoiceTranscript>
  /** The live socket: its frames are `VoiceLiveMessage` events, not a request and a reply. */
  readonly live: EntrypointProtocol<OpenRequest, OpenValue>
}

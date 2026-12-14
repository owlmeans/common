import type { VoiceLimits } from '@owlmeans/common-voice'
import type { BasicConfig, BasicContext } from '@owlmeans/context'
import type { AbstractRequest } from '@owlmeans/entrypoint'
import type { Connection } from '@owlmeans/socket'
import type { VoiceHandlerHooks } from '../handlers/types.js'

/** The ceilings of a live session. */
export interface VoiceLiveLimits extends Partial<Pick<VoiceLimits, 'maxSeconds' | 'maxBytes'>> {
  /** No audio for this long finishes the session, in milliseconds; default `VOICE_LIVE_IDLE_MS`. */
  idleMs?: number
}

/**
 * What an application decides around each live session — the file-mode hooks (the same object may
 * serve both: `enabled`, `live`, `admit`, `options`, `settle`), plus how the socket authenticates.
 * `admit` and `options` receive the `start` frame's hints as a `VoiceTranscribeQuery` (no `seconds`).
 */
export interface VoiceLiveHandlerHooks<A = unknown, C extends BasicContext<BasicConfig> = BasicContext<BasicConfig>>
  extends VoiceHandlerHooks<A, C> {
  /**
   * Runs first on every new socket, before any frame is read — where an application installs the
   * in-band authentication of a socket under an unguarded base (`connection.authenticate = …`). It
   * must leave `request.auth` (and the organization) on the same `request` the other hooks receive.
   */
  connect?: (connection: Connection, request: AbstractRequest, context: C) => void | Promise<void>
  /** `maxSeconds` (default `VOICE_LIMITS.maxSeconds`) and `idleMs`; `maxBytes` is not read here. */
  limits?: VoiceLiveLimits
}

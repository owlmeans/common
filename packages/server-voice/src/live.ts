import { VOICE_LIMITS, VOICE_LIVE_IDLE_MS, VoiceLiveMessage, VoiceUnavailableError } from '@owlmeans/common-voice'
import type { VoiceProtocols } from '@owlmeans/common-voice'
import type { BasicConfig, BasicContext } from '@owlmeans/context'
import type { AbstractRequest } from '@owlmeans/entrypoint'
import type { BoundEntrypointHandler } from '@owlmeans/server-entrypoint'
import { connection } from '@owlmeans/server-socket'
import { MessageType } from '@owlmeans/socket'
import type { EventMessage } from '@owlmeans/socket'
import { VOICE_SERVICE } from './consts.js'
import { voiceServiceOf } from './service.js'
import type { VoiceLiveHandlerHooks } from './live/types.js'
import type { VoiceService } from './types.js'
import { makeVoiceLiveRelay } from './utils/relay.js'

/**
 * The handler of a voice tree's `live` socket (`@owlmeans/server-socket`'s `connection()`): every
 * socket gets its own relay, one session at a time. `start` → `enabled`, `live`, `admit`, `options`,
 * the live provider opened → `ready`; `audio` metered and forwarded up to `maxSeconds`; `stop` (or
 * the ceiling, or `idleMs` without audio) → `done` after `settle`; `cancel` or a closed socket drop
 * the session. Refusals and failures are `error` frames; the socket stays open. Guards and gates of
 * the route are enforced before the handler runs; `connect` installs an in-band authentication.
 */
export const voiceLiveHandlerOf = <A = unknown, C extends BasicContext<BasicConfig> = BasicContext<BasicConfig>>(
  protocols: VoiceProtocols, hooks: VoiceLiveHandlerHooks<A, C> = {},
): BoundEntrypointHandler<VoiceProtocols['live']> => {
  const maxSeconds = hooks.limits?.maxSeconds ?? VOICE_LIMITS.maxSeconds
  const idleMs = hooks.limits?.idleMs ?? VOICE_LIVE_IDLE_MS
  const alias = hooks.alias ?? VOICE_SERVICE

  return connection(protocols.live, async (conn, ctx, handled) => {
    const context = ctx as unknown as C
    const request = handled as unknown as AbstractRequest
    await hooks.connect?.(conn, request, context)

    const host = (): VoiceService | null => {
      try {
        return voiceServiceOf(context, alias)
      } catch (error) {
        if (error instanceof VoiceUnavailableError) return null
        throw error
      }
    }
    const relay = makeVoiceLiveRelay<A, C>({
      hooks, context, request, host, maxSeconds, idleMs,
      send: async (event, payload) => { await conn.notify(event, payload) },
    })

    conn.observe(VoiceLiveMessage.Start, async message => { relay.start(message.payload) })
    conn.observe(VoiceLiveMessage.Audio, async message => { relay.audio(message.payload) })
    conn.observe(VoiceLiveMessage.Stop, async () => { relay.stop() })
    conn.observe(VoiceLiveMessage.Cancel, async () => { relay.cancel() })
    conn.listen(async raw => {
      const message = raw as EventMessage<unknown>
      if (typeof raw === 'object' && message.type === MessageType.System && message.event === 'close') {
        relay.close()
      }
    })
  })
}

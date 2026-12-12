import {
  VOICE_AUDIO_TYPES, VOICE_LIMITS, VoiceEmptyError, VoiceError, VoiceProviderError, VoiceTooLongError,
  voiceTypeHelper, VoiceUnavailableError, VoiceUnsupportedTypeError,
} from '@owlmeans/common-voice'
import type { VoiceProtocols, VoiceTranscribeQuery, VoiceTranscript } from '@owlmeans/common-voice'
import type { BasicConfig, BasicContext } from '@owlmeans/context'
import type { AbstractRequest, EntrypointProtocolDeclaration } from '@owlmeans/entrypoint'
import { logger } from '@owlmeans/log'
import { streamBodyOf } from '@owlmeans/route'
import { handlers, streamedBody } from '@owlmeans/server-api'
import { bind } from '@owlmeans/server-entrypoint'
import type { ServerProtocolEntrypoint } from '@owlmeans/server-entrypoint'
import { VOICE_SERVICE } from './consts.js'
import { voiceServiceOf } from './service.js'
import type { VoiceHandlerHooks, VoiceHandlers } from './handlers/types.js'
import type { VoiceAudio, VoiceOutcome, VoiceProviderResult, VoiceService } from './types.js'
import { voiceBodyUtils } from './utils/body.js'
import { voiceSecondsUtils } from './utils/seconds.js'
import { voiceSniffUtils } from './utils/sniff.js'

const log = logger('voice')

/**
 * HTTP handlers of a voice tree over the context's voice host (the `live` socket has its own,
 * `voiceLiveHandlerOf`). `transcribe` runs, in order: the
 * `enabled` check (503), `admit` before a byte of the body is read, the body read under its ceiling,
 * the emptiness check (400), the type and container check (415), the duration check against the
 * client's measure and the size floor (413), the provider (502 on failure), then `settle` with the
 * billed seconds — and answers the trimmed transcript. Audio and text never reach a log.
 */
export const voiceHandlersOf = <A = unknown, C extends BasicContext<BasicConfig> = BasicContext<BasicConfig>>(
  protocols: VoiceProtocols, hooks: VoiceHandlerHooks<A, C> = {},
): VoiceHandlers => {
  const api = handlers<C>()
  const declared = streamBodyOf(protocols.transcribe.route.route)
  const routeBytes = declared?.maxBytes ?? VOICE_LIMITS.maxBytes
  const maxBytes = Math.min(routeBytes, hooks.limits?.maxBytes ?? routeBytes)
  const maxSeconds = hooks.limits?.maxSeconds ?? VOICE_LIMITS.maxSeconds
  const types = [...new Set((declared?.types ?? VOICE_AUDIO_TYPES).map(voiceTypeHelper.baseOf))]
  const alias = hooks.alias ?? VOICE_SERVICE

  const hostOf = (context: C): VoiceService | null => {
    try {
      return voiceServiceOf(context, alias)
    } catch (error) {
      if (error instanceof VoiceUnavailableError) return null
      throw error
    }
  }

  const enabledFor = async (request: AbstractRequest, context: C, host: VoiceService | null): Promise<boolean> =>
    host?.available() === true && (hooks.enabled == null || await hooks.enabled(request, context))

  /** Live streaming for this request — asked only of a host that has a live provider. */
  const liveFor = async (request: AbstractRequest, context: C, host: VoiceService, enabled: boolean): Promise<boolean> =>
    enabled && host.liveAvailable()
    && (hooks.live == null || await hooks.live(request, context))

  const options = api.request(protocols.options, async (request, context) => {
    const host = hostOf(context)
    const enabled = await enabledFor(request, context, host)

    return {
      enabled, maxSeconds, maxBytes, types: [...types],
      ...(host?.activeLive() != null ? { live: await liveFor(request, context, host, enabled) } : {}),
    }
  })

  const transcribe = api.request(protocols.transcribe, async (request, context): Promise<VoiceTranscript> => {
    const body = streamedBody(request)
    try {
      const host = hostOf(context)
      if (host == null || !await enabledFor(request, context, host)) {
        throw new VoiceUnavailableError('disabled')
      }
      const query: VoiceTranscribeQuery = request.query ?? {}
      const admission = hooks.admit != null ? await hooks.admit(request, query, context) : undefined as A

      const bytes = await voiceBodyUtils.read(body.stream, maxBytes)
      if (bytes.byteLength < VOICE_LIMITS.minBytes) {
        throw new VoiceEmptyError(`${bytes.byteLength}`)
      }
      const type = voiceTypeHelper.baseOf(body.type ?? '')
      if (!voiceTypeHelper.isAccepted(type, types) || !voiceSniffUtils.matches(type, bytes)) {
        throw new VoiceUnsupportedTypeError(type !== '' ? type : 'none')
      }
      const floor = voiceSecondsUtils.floorOf(bytes.byteLength)
      if (voiceSecondsUtils.exceeds(query.seconds, floor, maxSeconds)) {
        throw new VoiceTooLongError(`seconds:${maxSeconds}`)
      }

      const asked = hooks.options != null ? await hooks.options(request, query, admission, context) : {}
      const chosen = asked.provider != null ? host.get(asked.provider) : host.active()
      if (chosen == null) {
        throw new VoiceUnavailableError(asked.provider ?? 'no-provider')
      }
      const audio: VoiceAudio = {
        bytes, type, filename: voiceTypeHelper.filenameOf(type), ...(query.seconds != null ? { seconds: query.seconds } : {}),
      }
      let result: VoiceProviderResult
      try {
        result = await host.transcribe(audio, {
          ...(query.language != null ? { language: query.language } : {}), ...asked, provider: chosen.id,
        })
      } catch (error) {
        log.warn('Voice provider failed', { provider: chosen.id, bytes: bytes.byteLength, type, error })
        throw error instanceof VoiceError ? error : new VoiceProviderError(chosen.id)
      }

      const text = result.text.trim()
      const outcome: VoiceOutcome = {
        provider: chosen.id, model: result.model,
        seconds: voiceSecondsUtils.billedOf(result.usage, query.seconds, floor, maxSeconds),
        usage: result.usage, bytes: bytes.byteLength, type, empty: text === '',
      }
      await hooks.settle?.(request, admission, outcome, context)
      log.debug('Voice transcribed', {
        provider: outcome.provider, model: outcome.model, seconds: outcome.seconds, bytes: outcome.bytes, type,
        empty: outcome.empty, textLength: text.length,
      })

      return { text, seconds: outcome.seconds, ...(result.language != null ? { language: result.language } : {}) }
    } finally {
      await voiceBodyUtils.drain(body.stream)
    }
  })

  const serve: VoiceHandlers['serve'] = () => {
    const bound: Array<ServerProtocolEntrypoint<EntrypointProtocolDeclaration>> = [
      bind(protocols.base),
      bind(protocols.options, options),
      bind(protocols.transcribe, transcribe),
    ]

    return bound
  }

  return { options, transcribe, serve }
}

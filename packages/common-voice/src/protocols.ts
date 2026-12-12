import { contract, openProtocol, protocol, typed } from '@owlmeans/entrypoint'
import type { BinaryBody, EntrypointOptions } from '@owlmeans/entrypoint'
import { backend, route, RouteMethod, socket, streamBody } from '@owlmeans/route'
import type { RouteOptions } from '@owlmeans/route'
import { DEFAULT_VOICE_ALIAS, VOICE_AUDIO_TYPES, VOICE_LIMITS, VOICE_LIVE_PATH } from './consts.js'
import { VoiceTranscribeQuerySchema } from './schemas.js'
import type { VoiceProtocolOptions, VoiceProtocols } from './protocols/types.js'
import type { VoiceOptions, VoiceTranscribeQuery, VoiceTranscript } from './types.js'

/**
 * The voice protocol tree. A tree with a `parent` inherits its guards and gate; one without may carry
 * `guards`/`gate` itself. The recording travels as the raw body of `transcribe`, under its own audio
 * content type. The `live` socket hangs under the voice base, or under `socketBase` when given.
 */
export const makeVoiceProtocols = (opts: VoiceProtocolOptions): VoiceProtocols => {
  const alias = opts.alias ?? DEFAULT_VOICE_ALIAS
  const maxBytes = opts.maxBytes ?? VOICE_LIMITS.maxBytes
  const types = opts.types ?? [...VOICE_AUDIO_TYPES]

  const located = (options: RouteOptions): RouteOptions => opts.service != null ? { ...options, service: opts.service } : options
  const baseOptions: EntrypointOptions | undefined = opts.parent != null
    ? undefined
    : { ...(opts.guards != null ? { guards: opts.guards } : {}), ...(opts.gate != null ? { gate: opts.gate } : {}) }

  const base = openProtocol(
    route(alias, opts.path, backend(located(opts.parent != null ? { parent: opts.parent } : {}))),
    baseOptions,
  )
  const child = (name: string, path: string, method: RouteMethod, extra: RouteOptions = {}) =>
    route(`${alias}:${name}`, path, backend(located({ parent: base, method, ...extra })))

  return {
    base,
    options: protocol(
      child('options', '/', RouteMethod.GET),
      contract(typed<VoiceOptions>()),
    ),
    transcribe: protocol(
      child('transcribe', '/transcribe', RouteMethod.POST, { protocolOptions: streamBody({ maxBytes, types }) }),
      contract.request({
        query: typed<VoiceTranscribeQuery>(VoiceTranscribeQuerySchema), body: typed<BinaryBody>(),
      }, typed<VoiceTranscript>()),
    ),
    live: openProtocol(route(
      `${alias}:live`,
      opts.socketBase != null ? `${opts.path}${VOICE_LIVE_PATH}` : VOICE_LIVE_PATH,
      socket(located({ parent: opts.socketBase ?? base })),
    )),
  }
}

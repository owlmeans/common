import { voiceTypeHelper } from '@owlmeans/common-voice'
import type { VoiceProtocols, VoiceTranscribeQuery } from '@owlmeans/common-voice'
import type { BasicConfig, BasicContext } from '@owlmeans/context'
import type { VoiceClient } from './client/types.js'

/**
 * The voice calls over a tree the context binds with client entrypoints (`bindAll(protocols)` of
 * `@owlmeans/client-entrypoint`) — in a browser, a native app or a Bun process.
 */
export const makeVoiceClient = (ctx: BasicContext<BasicConfig>, protocols: VoiceProtocols): VoiceClient => {
  const options: VoiceClient['options'] = async () => await ctx.entrypoint(protocols.options).call()

  const transcribe: VoiceClient['transcribe'] = async (recording, opts = {}) => {
    const type = voiceTypeHelper.baseOf(recording.type !== '' ? recording.type : recording.blob.type)
    const query: VoiceTranscribeQuery = {
      ...(Number.isFinite(recording.seconds) && recording.seconds > 0 ? { seconds: Math.round(recording.seconds * 100) / 100 } : {}),
      ...(opts.language != null && opts.language !== '' ? { language: opts.language } : {}),
      ...(opts.scope != null && opts.scope !== '' ? { scope: opts.scope } : {}),
    }
    // The recording's own base type goes as the content type: the transport would otherwise send the
    // route's first accepted type, and the service checks the bytes against what is declared.
    const request = {
      body: recording.blob,
      query,
      headers: { 'content-type': type },
      ...(opts.signal != null ? { signal: opts.signal } : {}),
      ...(opts.onUploadProgress != null ? { onUploadProgress: opts.onUploadProgress } : {}),
    }

    return await ctx.entrypoint(protocols.transcribe).call(request)
  }

  return { options, transcribe }
}

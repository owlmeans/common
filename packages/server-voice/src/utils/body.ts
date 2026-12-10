import { VoiceTooLongError } from '@owlmeans/common-voice'
import type { VoiceBodyUtils } from './body/types.js'

export const createVoiceBodyUtils = (): VoiceBodyUtils => {
  const read: VoiceBodyUtils['read'] = async (stream, maxBytes) => {
    const chunks: Uint8Array[] = []
    let total = 0
    // Past the ceiling the rest is still read (bounded by the route's own limit) and dropped, so the
    // refusal reaches a client that is still sending instead of a closed connection.
    for await (const chunk of stream) {
      const bytes = typeof chunk === 'string' ? new TextEncoder().encode(chunk) : chunk as Uint8Array
      total += bytes.byteLength
      if (total <= maxBytes) {
        chunks.push(bytes)
      }
    }
    if (total > maxBytes) {
      throw new VoiceTooLongError(`bytes:${maxBytes}`)
    }
    const joined = new Uint8Array(total)
    let offset = 0
    for (const chunk of chunks) {
      joined.set(chunk, offset)
      offset += chunk.byteLength
    }

    return joined
  }

  const drain: VoiceBodyUtils['drain'] = async stream => {
    if (stream.readableEnded || stream.destroyed || stream.errored != null) {
      return
    }
    await new Promise<void>(resolve => {
      const done = (): void => {
        stream.off('end', done)
        stream.off('close', done)
        stream.off('error', done)
        resolve()
      }
      stream.on('end', done)
      stream.on('close', done)
      stream.on('error', done)
      stream.resume()
    })
  }

  return { read, drain }
}

export const voiceBodyUtils = createVoiceBodyUtils()

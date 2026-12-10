import { VOICE_LIVE_FORMAT } from '@owlmeans/common-voice'
import { VOICE_LEVEL_GAIN } from './consts.js'
import type { VoicePcmChunker, VoicePcmHelper, VoicePcmResampler } from './pcm/types.js'

export const createVoicePcmHelper = (): VoicePcmHelper => {
  const resampler: VoicePcmHelper['resampler'] = (inputRate, outputRate = VOICE_LIVE_FORMAT.rate) => {
    const ratio = inputRate / outputRate
    // Where the next output sample's window ends, in input samples from the start of the current call.
    let next = ratio
    let sum = 0
    let count = 0
    let last = 0

    const push: VoicePcmResampler['push'] = samples => {
      const out: number[] = []
      let position = 0
      for (const sample of samples) {
        position += 1
        if (ratio >= 1) {
          sum += sample
          count += 1
          if (position >= next) {
            out.push(sum / count)
            sum = 0
            count = 0
            next += ratio
          }
        } else {
          last = sample
          while (next <= position) {
            out.push(last)
            next += ratio
          }
        }
      }
      next -= position

      return Float32Array.from(out)
    }

    return { push }
  }

  const pcm16: VoicePcmHelper['pcm16'] = samples => {
    const bytes = new Uint8Array(samples.length * 2)
    const view = new DataView(bytes.buffer)
    samples.forEach((sample, index) => {
      const clipped = Math.max(-1, Math.min(1, Number.isFinite(sample) ? sample : 0))
      view.setInt16(index * 2, Math.round(clipped < 0 ? clipped * 0x8000 : clipped * 0x7fff), true)
    })

    return bytes
  }

  const chunker: VoicePcmHelper['chunker'] = (size, emit) => {
    const frame = new Uint8Array(size)
    let filled = 0

    const push: VoicePcmChunker['push'] = bytes => {
      let offset = 0
      while (offset < bytes.length) {
        const take = Math.min(bytes.length - offset, size - filled)
        frame.set(bytes.subarray(offset, offset + take), filled)
        filled += take
        offset += take
        if (filled === size) {
          emit(frame.slice(0))
          filled = 0
        }
      }
    }

    const flush: VoicePcmChunker['flush'] = () => {
      if (filled > 0) {
        emit(frame.slice(0, filled))
        filled = 0
      }
    }

    return { push, flush }
  }

  const levelOf: VoicePcmHelper['levelOf'] = samples => {
    if (samples.length === 0) {
      return 0
    }
    let sum = 0
    for (const sample of samples) {
      sum += sample * sample
    }

    return Math.min(1, Math.sqrt(sum / samples.length) * VOICE_LEVEL_GAIN)
  }

  return { resampler, pcm16, chunker, levelOf }
}

export const voicePcmHelper = createVoicePcmHelper()

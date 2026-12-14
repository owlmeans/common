import { describe, expect, test } from 'bun:test'
import { VOICE_LIVE_BYTES_PER_SECOND, VOICE_LIVE_CHUNK_MS } from '@owlmeans/common-voice'
import { VOICE_STREAM_WORKLET, VOICE_STREAM_WORKLET_SOURCE } from '../src/consts.js'
import { voicePcmHelper } from '../src/pcm.js'
import { makeBrowserVoiceStreamer } from '../src/streamer.js'

const ramp = (length: number, from: number = 0): Float32Array => Float32Array.from({ length }, (_, index) => from + index)

describe('@owlmeans/web-voice — voicePcmHelper.resampler', () => {
  test('48 kHz → 24 kHz averages each pair; the remainder carries over to the next call', () => {
    const resampler = voicePcmHelper.resampler(48_000)

    expect([...resampler.push(Float32Array.from([1, 3, 5, 7, 9]))]).toEqual([2, 6])
    // The odd sample (9) waits for its pair.
    expect([...resampler.push(Float32Array.from([11, 0, 4]))]).toEqual([10, 2])
  })

  test('44.1 kHz yields 24 000 samples a second across uneven calls, without drift', () => {
    const resampler = voicePcmHelper.resampler(44_100)
    let produced = 0
    let fed = 0
    for (const size of [128, 1024, 333, 4096, 2205, 1]) {
      while (fed + size <= 44_100 * 3) {
        produced += resampler.push(ramp(size)).length
        fed += size
      }
    }
    produced += resampler.push(ramp(44_100 * 3 - fed)).length

    expect(produced).toBeGreaterThanOrEqual(24_000 * 3 - 1)
    expect(produced).toBeLessThanOrEqual(24_000 * 3)
  })

  test('the same rate passes samples through; a lower rate holds samples to fill 24 kHz', () => {
    expect([...voicePcmHelper.resampler(24_000).push(Float32Array.from([0.5, -0.5]))]).toEqual([0.5, -0.5])

    const up = voicePcmHelper.resampler(16_000)
    const out = up.push(ramp(16_000))
    expect(out.length).toBe(24_000)
    expect([...out.slice(0, 6)]).toEqual([0, 1, 1, 2, 3, 3])
  })
})

describe('@owlmeans/web-voice — voicePcmHelper.pcm16 and levelOf', () => {
  test('float samples become signed 16-bit little-endian, clipped at full scale', () => {
    const bytes = voicePcmHelper.pcm16(Float32Array.from([0, 1, -1, 0.5, 2, -2, Number.NaN]))
    const view = new DataView(bytes.buffer)

    expect(bytes.byteLength).toBe(14)
    expect(Array.from({ length: 7 }, (_, index) => view.getInt16(index * 2, true))).toEqual([0, 32767, -32768, 16384, 32767, -32768, 0])
    expect([...bytes.slice(2, 4)]).toEqual([0xff, 0x7f])
  })

  test('the level is the scaled RMS, at most 1, 0 for silence or nothing', () => {
    expect(voicePcmHelper.levelOf(new Float32Array(64))).toBe(0)
    expect(voicePcmHelper.levelOf(new Float32Array())).toBe(0)
    expect(voicePcmHelper.levelOf(new Float32Array(64).fill(0.1))).toBeCloseTo(0.4, 5)
    expect(voicePcmHelper.levelOf(new Float32Array(64).fill(0.9))).toBe(1)
  })
})

describe('@owlmeans/web-voice — voicePcmHelper.chunker', () => {
  test('frames of exactly the size go out as they fill; flush sends the partial one', () => {
    const frames: Uint8Array[] = []
    const chunker = voicePcmHelper.chunker(4, frame => { frames.push(frame) })
    chunker.push(Uint8Array.from([1, 2, 3]))
    chunker.push(Uint8Array.from([4, 5, 6, 7, 8, 9, 10]))
    chunker.flush()
    chunker.flush()

    expect(frames.map(frame => [...frame])).toEqual([[1, 2, 3, 4], [5, 6, 7, 8], [9, 10]])
  })

  test('100 ms of the live format is 4 800 bytes: one frame per tenth of a second', () => {
    const frames: Uint8Array[] = []
    const size = VOICE_LIVE_BYTES_PER_SECOND * VOICE_LIVE_CHUNK_MS / 1000
    const chunker = voicePcmHelper.chunker(size, frame => { frames.push(frame) })
    const resampler = voicePcmHelper.resampler(48_000)
    for (let batch = 0; batch < 47; batch++) {
      chunker.push(voicePcmHelper.pcm16(resampler.push(new Float32Array(1024))))
    }

    expect(size).toBe(4_800)
    // 47 batches of 1 024 samples at 48 kHz ≈ 1.003 s → ten full frames.
    expect(frames).toHaveLength(10)
    expect(frames.every(frame => frame.byteLength === 4_800)).toBe(true)
  })
})

describe('@owlmeans/web-voice — browser streamer', () => {
  test('without a microphone API it is unsupported and refuses to start; the worklet registers its processor', async () => {
    const streamer = makeBrowserVoiceStreamer()
    expect(streamer.supported?.()).toBe(false)
    expect(streamer.level()).toBe(0)
    expect(streamer.elapsedMs?.()).toBe(0)
    let refused: unknown
    try {
      await streamer.start(() => {})
    } catch (error) {
      refused = error
    }
    expect((refused as DOMException).name).toBe('NotSupportedError')
    streamer.cancel()
    await streamer.stop()

    expect(VOICE_STREAM_WORKLET_SOURCE).toContain(`registerProcessor('${VOICE_STREAM_WORKLET}'`)
  })
})

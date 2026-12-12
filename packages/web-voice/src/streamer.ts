import type { VoiceStreamer } from '@owlmeans/client-voice'
import { VOICE_LIVE_BYTES_PER_SECOND, VOICE_LIVE_CHUNK_MS, VOICE_LIVE_FORMAT } from '@owlmeans/common-voice'
import { VOICE_STREAM_BATCH_SAMPLES, VOICE_STREAM_FLUSH_MS, VOICE_STREAM_WORKLET, VOICE_STREAM_WORKLET_SOURCE } from './consts.js'
import { voicePcmHelper } from './pcm.js'
import type { VoicePcmChunker, VoicePcmResampler } from './pcm/types.js'
import type { BrowserVoiceStreamerOptions } from './types.js'

/**
 * The browser microphone as a live PCM stream: `getUserMedia` (mono, echo cancellation, noise
 * suppression, auto gain) into an `AudioContext` at the device's rate, an `AudioWorklet` (from a Blob
 * URL, revoked once loaded) batching the samples to the page, which resamples them to 24 kHz
 * (`voicePcmHelper`), converts them to PCM16 and sends frames of 100 ms. The level is the RMS of the
 * latest batch. `stop()` sends the last partial frame; `stop()` and `cancel()` stop every track (the
 * browser's microphone indicator goes off) and close the audio context. One stream at a time.
 */
export const makeBrowserVoiceStreamer = (options: BrowserVoiceStreamerOptions = {}): VoiceStreamer => {
  const chunkBytes = options.chunkBytes ?? VOICE_LIVE_BYTES_PER_SECOND * VOICE_LIVE_CHUNK_MS / 1000
  let stream: MediaStream | null = null
  let audio: AudioContext | null = null
  let node: AudioWorkletNode | null = null
  let resampler: VoicePcmResampler | null = null
  let chunker: VoicePcmChunker | null = null
  let current = 0
  let startedAt = 0
  let active = false

  const supported: NonNullable<VoiceStreamer['supported']> = () =>
    typeof navigator !== 'undefined' && typeof navigator.mediaDevices?.getUserMedia === 'function'
    && typeof AudioContext !== 'undefined' && typeof AudioWorkletNode !== 'undefined'
    && typeof URL?.createObjectURL === 'function'

  const release = (): void => {
    if (node != null) {
      node.port.onmessage = null
      try {
        node.disconnect()
      } catch {
        // Already disconnected.
      }
    }
    node = null
    stream?.getTracks().forEach(track => track.stop())
    stream = null
    if (audio != null) {
      void audio.close().catch(() => undefined)
    }
    audio = null
    resampler = null
    chunker = null
    current = 0
    active = false
  }

  const take = (samples: Float32Array): void => {
    if (resampler == null || chunker == null) {
      return
    }
    current = voicePcmHelper.levelOf(samples)
    chunker.push(voicePcmHelper.pcm16(resampler.push(samples)))
  }

  const start: VoiceStreamer['start'] = async onChunk => {
    if (active || stream != null) {
      throw new DOMException('A stream already runs', 'InvalidStateError')
    }
    if (!supported()) {
      throw new DOMException('Streaming is not supported here', 'NotSupportedError')
    }
    stream = await navigator.mediaDevices.getUserMedia({
      audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true, ...options.constraints },
    })
    try {
      audio = new AudioContext()
      const url = URL.createObjectURL(new Blob([VOICE_STREAM_WORKLET_SOURCE], { type: 'text/javascript' }))
      try {
        await audio.audioWorklet.addModule(url)
      } finally {
        URL.revokeObjectURL(url)
      }
      if (audio == null || stream == null) {
        // Cancelled while the worklet loaded.
        throw new DOMException('The stream was cancelled', 'AbortError')
      }
      resampler = voicePcmHelper.resampler(audio.sampleRate, VOICE_LIVE_FORMAT.rate)
      chunker = voicePcmHelper.chunker(chunkBytes, onChunk)
      node = new AudioWorkletNode(audio, VOICE_STREAM_WORKLET, {
        numberOfInputs: 1, numberOfOutputs: 1, channelCount: 1, channelCountMode: 'explicit',
        processorOptions: { batch: options.batchSamples ?? VOICE_STREAM_BATCH_SAMPLES },
      })
      node.port.onmessage = event => { take(event.data as Float32Array) }
      audio.createMediaStreamSource(stream).connect(node)
      // The worklet writes nothing to its output: connected to the destination it is pulled, silently.
      node.connect(audio.destination)
      if (audio.state === 'suspended') {
        await audio.resume()
      }
      startedAt = performance.now()
      active = true
    } catch (error) {
      release()
      throw error
    }
  }

  const stop: VoiceStreamer['stop'] = async () => {
    const worklet = node
    if (!active || worklet == null) {
      release()
      return
    }
    // The worklet's partial batch, then the partial frame — the last words are not cut.
    await new Promise<void>(resolve => {
      const timer = setTimeout(resolve, VOICE_STREAM_FLUSH_MS)
      worklet.port.onmessage = event => {
        clearTimeout(timer)
        take(event.data as Float32Array)
        resolve()
      }
      worklet.port.postMessage('flush')
    })
    chunker?.flush()
    release()
  }

  const cancel: VoiceStreamer['cancel'] = () => { release() }

  const level: VoiceStreamer['level'] = () => active ? current : 0

  const elapsedMs: NonNullable<VoiceStreamer['elapsedMs']> = () => active ? performance.now() - startedAt : 0

  return { supported, start, stop, cancel, level, elapsedMs }
}

import type { VoiceRecorder } from '@owlmeans/client-voice'
import { voiceTypeHelper } from '@owlmeans/common-voice'
import {
  DEFAULT_VOICE_BITS_PER_SECOND, DEFAULT_VOICE_TIMESLICE_MS, VOICE_LEVEL_FFT_SIZE, VOICE_LEVEL_GAIN, VOICE_RECORDER_TYPES,
} from './consts.js'
import { voiceMimeHelper } from './mime.js'
import type { BrowserVoiceRecorderOptions } from './types.js'

/**
 * The browser microphone: `getUserMedia` (mono, echo cancellation, noise suppression, auto gain) into
 * a `MediaRecorder` of the first supported type (`voiceMimeHelper.pick`), the level from an
 * `AnalyserNode`'s RMS, the duration from `performance.now()`. `stop()` joins the chunks into one Blob
 * of the recorder's base type; `stop()` and `cancel()` stop every track (the browser's microphone
 * indicator goes off) and close the audio context. One recording at a time.
 */
export const makeBrowserVoiceRecorder = (options: BrowserVoiceRecorderOptions = {}): VoiceRecorder => {
  let stream: MediaStream | null = null
  let recorder: MediaRecorder | null = null
  let audio: AudioContext | null = null
  let analyser: AnalyserNode | null = null
  let samples: Float32Array<ArrayBuffer> | null = null
  let chunks: Blob[] = []
  let startedAt = 0
  let active = false

  const supported: VoiceRecorder['supported'] = () =>
    typeof navigator !== 'undefined' && typeof navigator.mediaDevices?.getUserMedia === 'function'
    && typeof MediaRecorder !== 'undefined'

  const release = (): void => {
    stream?.getTracks().forEach(track => track.stop())
    stream = null
    if (audio != null) {
      void audio.close().catch(() => undefined)
    }
    audio = null
    analyser = null
    samples = null
    recorder = null
    active = false
  }

  /** The level meter — optional: a browser without Web Audio still records, at level 0. */
  const meter = (source: MediaStream): void => {
    try {
      audio = new AudioContext()
      analyser = audio.createAnalyser()
      analyser.fftSize = VOICE_LEVEL_FFT_SIZE
      audio.createMediaStreamSource(source).connect(analyser)
      samples = new Float32Array(analyser.fftSize)
    } catch {
      analyser = null
      samples = null
    }
  }

  const start: VoiceRecorder['start'] = async () => {
    if (active) {
      throw new DOMException('A recording already runs', 'InvalidStateError')
    }
    if (!supported()) {
      throw new DOMException('Recording is not supported here', 'NotSupportedError')
    }
    stream = await navigator.mediaDevices.getUserMedia({
      audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true, ...options.constraints },
    })
    try {
      const mimeType = voiceMimeHelper.pick(undefined, options.types ?? VOICE_RECORDER_TYPES) ?? ''
      recorder = new MediaRecorder(stream, {
        ...(mimeType !== '' ? { mimeType } : {}), audioBitsPerSecond: options.bitsPerSecond ?? DEFAULT_VOICE_BITS_PER_SECOND,
      })
      chunks = []
      recorder.ondataavailable = event => {
        if (event.data.size > 0) chunks.push(event.data)
      }
      meter(stream)
      recorder.start(options.timesliceMs ?? DEFAULT_VOICE_TIMESLICE_MS)
      startedAt = performance.now()
      active = true
    } catch (error) {
      release()
      throw error
    }
  }

  const stop: VoiceRecorder['stop'] = async () => {
    const current = recorder
    if (current == null || !active) {
      throw new DOMException('No recording runs', 'InvalidStateError')
    }
    await new Promise<void>(resolve => {
      if (current.state === 'inactive') {
        resolve()
        return
      }
      current.onstop = () => { resolve() }
      current.stop()
    })
    const seconds = (performance.now() - startedAt) / 1000
    const type = current.mimeType !== '' ? current.mimeType : chunks[0]?.type ?? ''
    const blob = new Blob(chunks, { type: voiceTypeHelper.baseOf(type) })
    chunks = []
    release()

    return { blob, type, seconds, bytes: blob.size }
  }

  const cancel: VoiceRecorder['cancel'] = () => {
    const current = recorder
    if (current != null && current.state !== 'inactive') {
      current.ondataavailable = null
      current.onstop = null
      try {
        current.stop()
      } catch {
        // Already stopping — the tracks are stopped below either way.
      }
    }
    chunks = []
    release()
  }

  const level: VoiceRecorder['level'] = () => {
    if (analyser == null || samples == null) {
      return 0
    }
    analyser.getFloatTimeDomainData(samples)
    let sum = 0
    for (const sample of samples) {
      sum += sample * sample
    }

    return Math.min(1, Math.sqrt(sum / samples.length) * VOICE_LEVEL_GAIN)
  }

  const elapsedMs: VoiceRecorder['elapsedMs'] = () => active ? performance.now() - startedAt : 0

  return {
    supported, start, stop, cancel, level, elapsedMs,
    get recording() { return active },
  }
}

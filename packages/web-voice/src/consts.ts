/** The library resource (`lib` namespace) every interface string of this package lives in. */
export const WEB_VOICE_RESOURCE = 'web-voice'

/**
 * The recorder types tried in order: Opus in WebM (Chromium, Firefox, Safari 18.4+), Opus in Ogg,
 * AAC in MP4 (older Safari), then the browser's own default (`''`).
 */
export const VOICE_RECORDER_TYPES: readonly string[] = Object.freeze([
  'audio/webm;codecs=opus',
  'audio/webm',
  'audio/ogg;codecs=opus',
  'audio/mp4',
  '',
])

/** The recorder's bitrate: speech stays clear at about 240 KB a minute. */
export const DEFAULT_VOICE_BITS_PER_SECOND = 32_000

/** The recorder's chunk interval — Safari drops chunks at 100 ms or less. */
export const DEFAULT_VOICE_TIMESLICE_MS = 1000

/** The analyser's window for the level meter. */
export const VOICE_LEVEL_FFT_SIZE = 1024

/** RMS of loud speech is about a quarter of full scale: the level is scaled up by this much. */
export const VOICE_LEVEL_GAIN = 4

/** The dictation button's default test id. */
export const VOICE_BUTTON_TEST_ID = 'voice-button'

/** The live caption's default test id. */
export const VOICE_LIVE_CAPTION_TEST_ID = 'voice-live-caption'

/** The most lines the live caption shows; a box too short for them gets fewer (at least one). */
export const VOICE_LIVE_CAPTION_LINES = 2

/** The samples the capture worklet batches into one message to the page (about 21 ms at 48 kHz). */
export const VOICE_STREAM_BATCH_SAMPLES = 1024

/** How long `stop` waits for the worklet's last partial batch, in milliseconds. */
export const VOICE_STREAM_FLUSH_MS = 60

/** The name the capture worklet registers its processor under. */
export const VOICE_STREAM_WORKLET = 'owlmeans-voice-pcm'

/**
 * The capture worklet, loaded from a Blob URL (a page's CSP must allow `blob:` for scripts): it
 * batches the first input channel into `processorOptions.batch` samples and posts each batch; a
 * message from the page posts the partial batch at once.
 */
export const VOICE_STREAM_WORKLET_SOURCE = `
class OwlMeansVoicePcm extends AudioWorkletProcessor {
  constructor(options) {
    super()
    this.size = (options && options.processorOptions && options.processorOptions.batch) || ${VOICE_STREAM_BATCH_SAMPLES}
    this.buffer = new Float32Array(this.size)
    this.filled = 0
    this.port.onmessage = () => {
      this.port.postMessage(this.buffer.slice(0, this.filled))
      this.filled = 0
    }
  }

  process(inputs) {
    const channel = inputs[0] && inputs[0][0]
    if (channel) {
      let offset = 0
      while (offset < channel.length) {
        const take = Math.min(channel.length - offset, this.size - this.filled)
        this.buffer.set(channel.subarray(offset, offset + take), this.filled)
        this.filled += take
        offset += take
        if (this.filled === this.size) {
          this.port.postMessage(this.buffer.slice(0))
          this.filled = 0
        }
      }
    }
    return true
  }
}
registerProcessor('${VOICE_STREAM_WORKLET}', OwlMeansVoicePcm)
`

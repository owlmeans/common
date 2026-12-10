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

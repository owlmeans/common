/** What a recording's media type says, and the name it travels under. */
export interface VoiceTypeHelper {
  /** The base media type: lower-cased, parameters stripped (`audio/webm;codecs=opus` → `audio/webm`). */
  baseOf: (type: string) => string
  /** The extension of an accepted type (`webm`, `ogg`, `mp4`, `m4a`, `mp3`, `wav`, `flac`); `''` for any other. */
  extensionOf: (type: string) => string
  /** The file name a recording travels under (`voice.webm`); `voice` for a type without an extension. */
  filenameOf: (type: string) => string
  /** Whether the base of `type` is one of `types` (compared by base) — `VOICE_AUDIO_TYPES` by default. */
  isAccepted: (type: string, types?: readonly string[]) => boolean
}

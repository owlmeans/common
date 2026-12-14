/** An audio container family a recording's head bytes are recognized as. */
// A closed set of families — a union is the honest type.
export type VoiceContainer = 'webm' | 'ogg' | 'mp4' | 'mpeg' | 'wav' | 'flac'

/** Which audio container a recording's head bytes open. */
export interface VoiceSniffUtils {
  /** The container the head bytes open, or `null` for anything else. */
  containerOf: (bytes: Uint8Array) => VoiceContainer | null
  /** Whether the bytes are the container the base media type claims. */
  matches: (type: string, bytes: Uint8Array) => boolean
}

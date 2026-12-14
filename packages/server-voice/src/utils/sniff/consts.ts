import type { VoiceContainer } from './types.js'

/** The container each accepted base media type claims. */
export const VOICE_TYPE_CONTAINERS: Readonly<Record<string, VoiceContainer>> = Object.freeze({
  'audio/webm': 'webm',
  'audio/ogg': 'ogg',
  'audio/mp4': 'mp4',
  'audio/x-m4a': 'mp4',
  'audio/mpeg': 'mpeg',
  'audio/wav': 'wav',
  'audio/x-wav': 'wav',
  'audio/wave': 'wav',
  'audio/flac': 'flac',
})

/** EBML magic (Matroska / WebM). */
export const EBML_MAGIC: readonly number[] = Object.freeze([0x1a, 0x45, 0xdf, 0xa3])

/** `OggS`. */
export const OGG_MAGIC: readonly number[] = Object.freeze([0x4f, 0x67, 0x67, 0x53])

/** `ftyp` at offset 4 (ISO base media: mp4, m4a). */
export const FTYP_MAGIC: readonly number[] = Object.freeze([0x66, 0x74, 0x79, 0x70])

/** `RIFF` at 0 and `WAVE` at 8. */
export const RIFF_MAGIC: readonly number[] = Object.freeze([0x52, 0x49, 0x46, 0x46])
export const WAVE_MAGIC: readonly number[] = Object.freeze([0x57, 0x41, 0x56, 0x45])

/** `ID3` (an MP3 with a tag). */
export const ID3_MAGIC: readonly number[] = Object.freeze([0x49, 0x44, 0x33])

/** `fLaC`. */
export const FLAC_MAGIC: readonly number[] = Object.freeze([0x66, 0x4c, 0x61, 0x43])

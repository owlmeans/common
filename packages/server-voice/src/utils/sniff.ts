import { voiceTypeHelper } from '@owlmeans/common-voice'
import {
  EBML_MAGIC, FLAC_MAGIC, FTYP_MAGIC, ID3_MAGIC, OGG_MAGIC, RIFF_MAGIC, VOICE_TYPE_CONTAINERS, WAVE_MAGIC,
} from './sniff/consts.js'
import type { VoiceSniffUtils } from './sniff/types.js'

/** Whether `bytes` carry `magic` at `offset`. */
const at = (bytes: Uint8Array, magic: readonly number[], offset: number = 0): boolean =>
  bytes.length >= offset + magic.length && magic.every((value, index) => bytes[offset + index] === value)

export const createVoiceSniffUtils = (): VoiceSniffUtils => {
  const containerOf: VoiceSniffUtils['containerOf'] = bytes => {
    if (at(bytes, EBML_MAGIC)) return 'webm'
    if (at(bytes, OGG_MAGIC)) return 'ogg'
    if (at(bytes, FTYP_MAGIC, 4)) return 'mp4'
    if (at(bytes, RIFF_MAGIC) && at(bytes, WAVE_MAGIC, 8)) return 'wav'
    if (at(bytes, FLAC_MAGIC)) return 'flac'
    // An MP3: a tag, or an MPEG audio frame (11 sync bits).
    if (at(bytes, ID3_MAGIC) || (bytes.length >= 2 && bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0)) return 'mpeg'

    return null
  }

  const matches: VoiceSniffUtils['matches'] = (type, bytes) => {
    const claimed = VOICE_TYPE_CONTAINERS[voiceTypeHelper.baseOf(type)]

    return claimed != null && containerOf(bytes) === claimed
  }

  return { containerOf, matches }
}

export const voiceSniffUtils = createVoiceSniffUtils()

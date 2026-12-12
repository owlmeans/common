import type { VoiceBase64Utils } from './base64/types.js'

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'

export const createVoiceBase64Utils = (): VoiceBase64Utils => {
  const encode: VoiceBase64Utils['encode'] = bytes => {
    const parts: string[] = []
    let index = 0
    for (; index + 2 < bytes.length; index += 3) {
      const value = (bytes[index] << 16) | (bytes[index + 1] << 8) | bytes[index + 2]
      parts.push(ALPHABET[value >> 18], ALPHABET[(value >> 12) & 63], ALPHABET[(value >> 6) & 63], ALPHABET[value & 63])
    }
    const rest = bytes.length - index
    if (rest === 1) {
      const value = bytes[index] << 16
      parts.push(ALPHABET[value >> 18], ALPHABET[(value >> 12) & 63], '==')
    } else if (rest === 2) {
      const value = (bytes[index] << 16) | (bytes[index + 1] << 8)
      parts.push(ALPHABET[value >> 18], ALPHABET[(value >> 12) & 63], ALPHABET[(value >> 6) & 63], '=')
    }

    return parts.join('')
  }

  return { encode }
}

export const voiceBase64Utils = createVoiceBase64Utils()

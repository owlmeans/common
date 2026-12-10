/** Bytes as base64, on every platform (no `btoa`, no `Buffer`). */
export interface VoiceBase64Utils {
  /** Canonical, padded base64 of `bytes`. */
  encode: (bytes: Uint8Array) => string
}

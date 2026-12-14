/** Resamples a running stream of float samples; the fraction between calls is kept. */
export interface VoicePcmResampler {
  /** The output samples the input completes, in order. */
  push: (samples: Float32Array) => Float32Array
}

/** Collects bytes into frames of one size. */
export interface VoicePcmChunker {
  /** Add bytes; every full frame goes out at once. */
  push: (bytes: Uint8Array) => void
  /** Send the partial frame left (if any). */
  flush: () => void
}

/** The microphone's float samples into the live format (`VOICE_LIVE_FORMAT`): pure, no Web Audio. */
export interface VoicePcmHelper {
  /**
   * A resampler from `inputRate` to `outputRate` (default 24 000): averaging over each output
   * sample's window when going down, holding the last sample when going up.
   */
  resampler: (inputRate: number, outputRate?: number) => VoicePcmResampler
  /** Float samples in `[-1, 1]` (clipped beyond) as PCM16 little-endian bytes. */
  pcm16: (samples: Float32Array) => Uint8Array
  /** A chunker sending frames of `size` bytes (a copy each) to `emit`. */
  chunker: (size: number, emit: (frame: Uint8Array) => void) => VoicePcmChunker
  /** The level of the samples, `0…1`: their RMS scaled by `VOICE_LEVEL_GAIN`. */
  levelOf: (samples: Float32Array) => number
}

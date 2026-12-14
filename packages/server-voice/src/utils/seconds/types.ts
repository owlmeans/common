import type { VoiceUsage } from '@owlmeans/common-voice'

/** The duration rules one recording is held and billed by. */
export interface VoiceSecondsUtils {
  /** The shortest duration `bytes` can hold at `VOICE_MAX_BITRATE`, in seconds. */
  floorOf: (bytes: number) => number
  /** Whether the client's measure or the size floor passes `maxSeconds` plus the tolerance. */
  exceeds: (claimed: number | undefined, floor: number, maxSeconds: number) => boolean
  /**
   * The billed seconds: the provider's reported duration when it has one, else the larger of the
   * client's measure and the size floor, clamped to `[1, maxSeconds]`.
   */
  billedOf: (usage: VoiceUsage, claimed: number | undefined, floor: number, maxSeconds: number) => number
}

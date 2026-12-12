import type { VoiceLiveChannel } from '../live/types.js'
import type { VoiceStreamer } from '../types.js'

/** The parts of one live dictation run. */
export interface VoiceLiveRun {
  streamer: VoiceStreamer
  /** The open channel; `null` before it opened and once the dictation dropped it itself. */
  channel: VoiceLiveChannel | null
  startedAt: number
  /** The auto-stop: the dictation's `maxSeconds`, at most the service's ceiling. */
  maxMs: number
}

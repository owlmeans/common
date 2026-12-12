import { SocketSystemEvent } from '@owlmeans/socket'

/** The system frames after which a live socket carries nothing more. */
export const VOICE_LIVE_ENDED_EVENTS: readonly string[] = Object.freeze([
  SocketSystemEvent.Close, SocketSystemEvent.Lost, SocketSystemEvent.Disconnected,
])

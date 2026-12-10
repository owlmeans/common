import type { Readable } from 'node:stream'

/** A streamed request body read whole under a ceiling, and the rest drained. */
export interface VoiceBodyUtils {
  /**
   * The body's bytes. `VoiceTooLongError` when it passes `maxBytes` (the rest is read and dropped);
   * the stream's own failure (the route's limit, a client abort) is thrown as it is.
   */
  read: (stream: Readable, maxBytes: number) => Promise<Uint8Array>
  /**
   * Read a body nobody consumed to its end, so the answer reaches a client that is still sending
   * (an early answer would close the connection under it). Bounded by the route's `maxBytes`.
   */
  drain: (stream: Readable) => Promise<void>
}

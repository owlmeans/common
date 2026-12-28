/** A model stream read with a limit on its silence. */
export interface StreamHelper {
  /**
   * The chunks of a model stream, each waited for at most `idleMs` — the wait for the stream itself included; the
   * time its reader spends on a chunk is not counted. A stream silent for longer is cut: the signal `start` was
   * given aborts and the read fails with `AGENT_CALL_STALLED`. Not a total cap: every chunk re-arms it. `idleMs` of
   * 0 or less waits without a limit.
   */
  guarded: <T>(start: (signal: AbortSignal) => Promise<AsyncIterable<T>>, idleMs: number) => AsyncGenerator<T>
}

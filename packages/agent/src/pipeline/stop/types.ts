import type { PipelineStopReason } from '../runner/types.js'

/** What {@link PipelineStopHelper.check} reads off a step's run context (`PipelineRunContext` is one). */
export interface PipelineStopTarget {
  /** The caller's cooperative stop — `PipelineRunContext.stop`; absent when the run was given none. */
  readonly stop?: AbortSignal
}

/**
 * Reads the runner's own stop signal — what `ctx.ask` throws when a question parks the run, and what a
 * composing step throws when its child stopped short. A step that catches it and goes on is committed
 * complete and a resume skips it; an adapter that must turn it into a value (a person port answering
 * "parked") recognizes it here, keeps it, and rethrows it once its step has ended.
 *
 * It also lets a step end ITSELF at the cooperative stop: a step that chains several long pieces of
 * work (episodes, rounds) checks the stop between them, and ends uncompleted instead of finishing all
 * of them first.
 */
export interface PipelineStopHelper {
  /**
   * Whether `e` is the runner's stop signal — by class name, so a signal thrown by another copy of the
   * package is recognized too.
   */
  is: (e: unknown) => boolean
  /** The stop's reason (`inquiry`, `budget`, `signal`, `stop`); `null` when `e` is not a stop. */
  reasonOf: (e: unknown) => PipelineStopReason | null
  /**
   * The runner's stop signal with the reason `stop`, for a step to THROW when it ends itself at the
   * cooperative stop. The runner reads it as its own stop: the step is NOT committed (what it already
   * `ctx.mark`ed stays), the run ends `Aborted` with `stopped: 'stop'`, and a resume runs the step
   * again from its marks. Never caught by the step that throws it.
   */
  signal: () => Error
  /**
   * Between two pieces of a step's work: throws {@link signal} when the cooperative stop was asked
   * (`ctx.stop` aborted), returns otherwise — a run given no stop never ends here. Mark what the
   * finished pieces produced before calling it, so the resumed step starts after them.
   */
  check: (ctx: PipelineStopTarget) => void
}

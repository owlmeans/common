import { PIPELINE_STOP_SIGNAL } from '../consts.js'
import type { PipelineStopReason } from '../runner/types.js'

/**
 * Ends a run on purpose, with work left to do.
 *
 * Thrown by the runner after a step has completed and committed, by `ctx.ask` when a question parks
 * the run, by a composing step whose child stopped short — and by a step that ends itself at the
 * cooperative stop (`pipelineStopHelper.signal`/`check`) — so it never reads as that step failing:
 * it is how a budget or a stop ends the graph without inventing a failure. Package-private: the
 * runner and the stop helper share it; everyone else reads it through `pipelineStopHelper`.
 */
export class PipelineStopSignal extends Error {
  constructor(public readonly reason: PipelineStopReason) {
    super(`pipeline-stop:${reason}`)
    this.name = PIPELINE_STOP_SIGNAL
  }
}

import type { PipelineStopReason } from './runner/types.js'

/**
 * The name the runner gives its stop signal — the error `ctx.ask` throws when a question parks the run and a
 * composing step throws when its child stopped short. Matched by name (`pipelineStopHelper.is`), so a signal of
 * another copy of the package is recognized too.
 */
export const PIPELINE_STOP_SIGNAL = 'PipelineStopSignal'

/** Every {@link PipelineStopReason}. */
export const PIPELINE_STOP_REASONS: readonly PipelineStopReason[] = Object.freeze(['budget', 'signal', 'stop', 'inquiry'])

/** The plugin's alias. Seated under it, so wiring it twice replaces rather than doubles. */
export const CUMULATIVE_RESULTS_PLUGIN = 'cumulative-results'

/** The answer shape a summary is asked for when its declaration names none. */
export const DEFAULT_RESULT_SUMMARY_SCHEMA: Record<string, unknown> = {
  type: 'object',
  properties: { summary: { type: 'string' } },
  required: ['summary'],
  additionalProperties: false,
}

import { PIPELINE_STOP_REASONS, PIPELINE_STOP_SIGNAL } from './consts.js'
import type { PipelineStopReason } from './runner/types.js'
import { PipelineStopSignal } from './stop/signal.js'
import type { PipelineStopHelper } from './stop/types.js'

export const createPipelineStopHelper = (): PipelineStopHelper => {
  const is: PipelineStopHelper['is'] = e => e instanceof Error && e.name === PIPELINE_STOP_SIGNAL

  const reasonOf: PipelineStopHelper['reasonOf'] = e => {
    if (!is(e)) {
      return null
    }
    const reason = (e as { reason?: unknown }).reason

    return typeof reason === 'string' && (PIPELINE_STOP_REASONS as readonly string[]).includes(reason)
      ? reason as PipelineStopReason
      : null
  }

  const signal: PipelineStopHelper['signal'] = () => new PipelineStopSignal('stop')

  const check: PipelineStopHelper['check'] = ctx => {
    if (ctx.stop?.aborted === true) {
      throw signal()
    }
  }

  return { is, reasonOf, signal, check }
}

export const pipelineStopHelper = createPipelineStopHelper()

/** Whether `e` is the runner's stop signal — {@link PipelineStopHelper.is}. */
export const isPipelineStop = pipelineStopHelper.is

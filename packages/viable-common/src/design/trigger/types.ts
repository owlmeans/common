import type { WorkcardDesignJob, WorkcardDesignJobTrigger } from '../types.js'

/**
 * The rules of a job's planning trigger (`WorkcardDesignJob.trigger`) — the one place that says whether a
 * trigger the design carries can be written into the target's planning producer chain. Every reader asks
 * `triggerOf`, which answers only a valid trigger: a job whose trigger fails is a job an endpoint enqueues.
 */
export interface JobTriggerHelper {
  /** The job's trigger when it carries a valid one — `app:<entity>`, a known `on`, a status exactly with `on: 'status'`; `null` otherwise. */
  triggerOf: (job: Pick<WorkcardDesignJob, 'trigger'>) => WorkcardDesignJobTrigger | null
  /** Whether a planning commit, not an endpoint, produces this job. */
  isTriggered: (job: Pick<WorkcardDesignJob, 'trigger'>) => boolean
}

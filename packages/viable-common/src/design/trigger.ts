/**
 * A job a PLANNING commit starts — the trigger a design gives a job whose record the planning mount stores.
 *
 * On a work-management project the records a person works on are planning cards and documents, written
 * through the planning mount: no endpoint of the application stores them, so no endpoint can enqueue the
 * job that should follow. The design names the write instead — a create of a type, or a move into a status —
 * and the target's planning producer chain (`sources/backend/src/planning/producers.ts`, an `after` commit
 * hook) enqueues the job with the committed card's id. A plain field update is never a trigger: a processor
 * writing its result back would start its own job again.
 */
import { JOB_TRIGGER_TYPE, JobTriggerOn } from './trigger/consts.js'
import type { JobTriggerHelper } from './trigger/types.js'
import type { WorkcardDesignJobTrigger } from './types.js'

export const createJobTriggerHelper = (): JobTriggerHelper => {
  const ONS = new Set<string>(Object.values(JobTriggerOn))

  const triggerOf: JobTriggerHelper['triggerOf'] = job => {
    const trigger = job.trigger as Partial<WorkcardDesignJobTrigger> | null | undefined
    if (trigger == null || typeof trigger !== 'object') return null
    const type = typeof trigger.type === 'string' ? trigger.type.trim() : ''
    const on = typeof trigger.on === 'string' ? trigger.on : ''
    const status = typeof trigger.status === 'string' ? trigger.status.trim() : ''
    if (!JOB_TRIGGER_TYPE.test(type) || !ONS.has(on)) return null
    if (on === JobTriggerOn.Status) return status !== '' ? { type, on: JobTriggerOn.Status, status } : null

    return { type, on: JobTriggerOn.Create }
  }

  const isTriggered: JobTriggerHelper['isTriggered'] = job => triggerOf(job) != null

  return { triggerOf, isTriggered }
}

export const jobTriggerHelper = createJobTriggerHelper()

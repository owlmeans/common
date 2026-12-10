import { describe, expect, it } from 'bun:test'

import { JobTriggerOn, jobTriggerHelper } from '../src/index.js'

describe('a job\'s record trigger', () => {
  it('answers a create or a status move of an app type', () => {
    expect(jobTriggerHelper.triggerOf({ trigger: { type: 'app:deal', on: JobTriggerOn.Create } }))
      .toEqual({ type: 'app:deal', on: JobTriggerOn.Create })
    expect(jobTriggerHelper.triggerOf({ trigger: { type: 'app:application-document', on: JobTriggerOn.Status, status: ' requested ' } }))
      .toEqual({ type: 'app:application-document', on: JobTriggerOn.Status, status: 'requested' })
    expect(jobTriggerHelper.isTriggered({ trigger: { type: 'app:deal', on: JobTriggerOn.Create } })).toBe(true)
  })

  it('answers a document revision and an own record\'s resource alias', () => {
    expect(jobTriggerHelper.triggerOf({ trigger: { type: 'app:application-document', on: JobTriggerOn.Revision } }))
      .toEqual({ type: 'app:application-document', on: JobTriggerOn.Revision })
    expect(jobTriggerHelper.triggerOf({ trigger: { type: 'invoice-batch', on: JobTriggerOn.Create } }))
      .toEqual({ type: 'invoice-batch', on: JobTriggerOn.Create })
    expect(jobTriggerHelper.triggerOf({ trigger: { type: 'invoice', on: JobTriggerOn.Status, status: 'issued' } }))
      .toEqual({ type: 'invoice', on: JobTriggerOn.Status, status: 'issued' })
  })

  it('reads a broken trigger as none — the job is an endpoint\'s', () => {
    expect(jobTriggerHelper.triggerOf({})).toBeNull()
    expect(jobTriggerHelper.triggerOf({ trigger: { type: 'app:', on: JobTriggerOn.Create } })).toBeNull()
    expect(jobTriggerHelper.triggerOf({ trigger: { type: 'app:Deal', on: JobTriggerOn.Create } })).toBeNull()
    expect(jobTriggerHelper.triggerOf({ trigger: { type: 'invoiceBatch', on: JobTriggerOn.Create } })).toBeNull()
    expect(jobTriggerHelper.triggerOf({ trigger: { type: 'other:deal', on: JobTriggerOn.Create } })).toBeNull()
    expect(jobTriggerHelper.triggerOf({ trigger: { type: 'app:deal', on: JobTriggerOn.Status } })).toBeNull()
    expect(jobTriggerHelper.triggerOf({ trigger: { type: 'app:deal', on: 'update' as JobTriggerOn } })).toBeNull()
    expect(jobTriggerHelper.isTriggered({ trigger: { type: 'App:Deal', on: JobTriggerOn.Create } })).toBe(false)
  })

  it('drops a status on a create or a revision', () => {
    expect(jobTriggerHelper.triggerOf({ trigger: { type: 'app:deal', on: JobTriggerOn.Create, status: 'won' } }))
      .toEqual({ type: 'app:deal', on: JobTriggerOn.Create })
    expect(jobTriggerHelper.triggerOf({ trigger: { type: 'app:brief', on: JobTriggerOn.Revision, status: 'won' } }))
      .toEqual({ type: 'app:brief', on: JobTriggerOn.Revision })
  })
})

describe('the stored design accepts a job\'s trigger', () => {
  it('validates a record-triggered job and refuses an unknown write', async () => {
    const { default: Ajv } = await import('ajv')
    const { NO_RUNTIME, WorkcardDesignSchema, workcardDesignHelper } = await import('../src/design/index.js')
    const { ProjectArea } = await import('../src/areas/consts.js')
    const validate = new Ajv({ allErrors: true, strict: false }).compile(WorkcardDesignSchema)
    const design = workcardDesignHelper.emptyWorkcardDesign({ code: 'US-1', narrative: 'As a seeker, I prepare a posting.', area: ProjectArea.User })
    const job = { queue: 'app-jobs', name: 'posting:prepare', path: '', purpose: 'Prepare.', reason: 'It calls a model.', idempotency: 'Keyed by id.' }
    design.runtime = { ...NO_RUNTIME, worker: true, jobs: [{ ...job, trigger: { type: 'app:deal', on: JobTriggerOn.Create } }] }
    expect(validate(design)).toBe(true)
    design.runtime.jobs = [{ ...job, trigger: { type: 'app:brief', on: JobTriggerOn.Revision } }]
    expect(validate(design)).toBe(true)
    design.runtime.jobs = [{ ...job, trigger: { type: 'invoice', on: JobTriggerOn.Status, status: 'issued' } }]
    expect(validate(design)).toBe(true)
    design.runtime.jobs = [{ ...job, trigger: { type: 'app:deal', on: 'update' as JobTriggerOn } }]
    expect(validate(design)).toBe(false)
    design.runtime.jobs = [{ ...job, trigger: { type: 'App Deal', on: JobTriggerOn.Create } }]
    expect(validate(design)).toBe(false)
  })
})

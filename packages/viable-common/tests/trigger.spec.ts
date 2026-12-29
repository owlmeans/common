import { describe, expect, it } from 'bun:test'

import { JobTriggerOn } from '../src/index.js'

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

import { describe, expect, test } from 'bun:test'
import Ajv from 'ajv'
import { ProjectArea } from '../src/areas/consts.js'
import {
  NO_RUNTIME, WorkcardDesignSchema, workcardDesignHelper,
} from '../src/design/index.js'
import type { WorkcardDesign, WorkcardDesignJob, WorkcardDesignJobSchedule } from '../src/design/index.js'

const JOB: WorkcardDesignJob = {
  queue: 'app-jobs', name: 'inventory-report:build', path: '', purpose: 'Builds the previous day\'s report.',
  reason: 'It is scheduled rather than requested.', idempotency: 'Skips a day whose report is stored.',
}

const designWith = (schedule?: WorkcardDesignJobSchedule | null): WorkcardDesign => ({
  ...workcardDesignHelper.emptyWorkcardDesign({ code: 'US-NIGHT', narrative: 'A nightly report.', area: ProjectArea.Admin }),
  runtime: { ...NO_RUNTIME, worker: true, jobs: [{ ...JOB, ...(schedule !== undefined ? { schedule } : {}) } as WorkcardDesignJob] },
})

describe('viable-common - the design schema on a job\'s schedule', () => {
  const validate = new Ajv({ allErrors: true, strict: false }).compile(WorkcardDesignSchema)

  test('accepts a job with no schedule, a null one, a cron pattern with its zone and an interval', () => {
    expect(validate(designWith())).toBe(true)
    expect(validate(designWith(null))).toBe(true)
    expect(validate(designWith({ cron: '7 2 * * *', tz: 'Europe/London' }))).toBe(true)
    expect(validate(designWith({ cron: '7 2 * * *', tz: 'UTC', immediately: true }))).toBe(true)
    expect(validate(designWith({ every: 900_000 }))).toBe(true)
  })

  test('refuses both, neither, a cron pattern without its zone, a zone beside an interval and a stray field', () => {
    expect(validate(designWith({ cron: '7 2 * * *', tz: 'UTC', every: 60_000 }))).toBe(false)
    expect(validate(designWith({}))).toBe(false)
    expect(validate(designWith({ cron: '7 2 * * *' }))).toBe(false)
    expect(validate(designWith({ every: 60_000, tz: 'UTC' }))).toBe(false)
    expect(validate(designWith({ cron: 'every night', tz: 'UTC' }))).toBe(false)
    expect(validate(designWith({ every: 0 }))).toBe(false)
    expect(validate(designWith({ every: 60_000, pattern: '* * * * *' } as never))).toBe(false)
  })
})

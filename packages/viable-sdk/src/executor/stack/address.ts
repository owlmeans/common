import { targetPortsHelper } from '@owlmeans/viable-common'
import type { TestStackAddress } from './types.local.js'

/** The ports and origins of a test stack at one offset of the port plan. */
export const makeTestStackAddress = (offset: number): TestStackAddress => {
  const plan = targetPortsHelper.plan(offset)
  const web = plan.test.web.base

  return {
    web,
    origins: [`http://localhost:${web}`, `http://127.0.0.1:${web}`],
    worker: plan.test.worker,
    iam: plan.test.iam,
    model: plan.test.model,
    api: app => targetPortsHelper.appPorts(plan, app).testApi,
  }
}

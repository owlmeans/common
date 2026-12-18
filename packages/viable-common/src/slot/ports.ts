import {
  TARGET_APP_API_PORT_BASE, TARGET_APP_API_PORT_STEP, TARGET_APP_MAX_INDEX, TARGET_APP_PRODUCTION_WEB_PORT_BASE,
  TARGET_APP_PRODUCTION_WEB_PORT_STEP, TARGET_APP_WEB_PORT_BASE, TARGET_APP_WEB_PORT_STEP, TARGET_PRODUCTION_WEB_PORT,
} from '../topology/apps/consts.js'
import { TARGET_API_PORT, TARGET_BOOTCHECK_PORT, TARGET_WEB_PORT, TARGET_WORKER_PORT } from './consts.js'
import {
  TARGET_PORT_BLOCK, TARGET_PORT_MAX, TARGET_TEST_API_PORT, TARGET_TEST_IAM_PORT, TARGET_TEST_MODEL_PORT,
  TARGET_TEST_WEB_PORT, TARGET_TEST_WORKER_PORT,
} from './ports/consts.js'
import type { TargetPortPlan, TargetPortSeries, TargetPortsHelper } from './ports/types.js'

export const createTargetPortsHelper = (): TargetPortsHelper => {
  const isCount = (value: number): boolean => Number.isInteger(value) && value >= 0

  const series = (base: number, step: number, offset: number): TargetPortSeries => ({ base: base + offset, step })

  const at = (of: TargetPortSeries, index: number): number => of.base + of.step * index

  const highest = (plan: TargetPortPlan): number => Math.max(
    plan.productionWeb, at(plan.appProductionWeb, TARGET_APP_MAX_INDEX), at(plan.appWeb, TARGET_APP_MAX_INDEX),
    at(plan.test.web, TARGET_APP_MAX_INDEX), plan.test.iam,
  )

  const plan: TargetPortsHelper['plan'] = (offset = 0) => {
    if (!isCount(offset)) throw new RangeError(`A port offset is a non-negative integer, not ${offset}`)
    const planned: TargetPortPlan = {
      offset,
      api: TARGET_API_PORT + offset,
      web: TARGET_WEB_PORT + offset,
      worker: TARGET_WORKER_PORT + offset,
      bootCheck: TARGET_BOOTCHECK_PORT + offset,
      productionWeb: TARGET_PRODUCTION_WEB_PORT + offset,
      appApi: series(TARGET_APP_API_PORT_BASE, TARGET_APP_API_PORT_STEP, offset),
      appWeb: series(TARGET_APP_WEB_PORT_BASE, TARGET_APP_WEB_PORT_STEP, offset),
      appProductionWeb: series(TARGET_APP_PRODUCTION_WEB_PORT_BASE, TARGET_APP_PRODUCTION_WEB_PORT_STEP, offset),
      test: {
        api: series(TARGET_TEST_API_PORT, TARGET_APP_API_PORT_STEP, offset),
        worker: TARGET_TEST_WORKER_PORT + offset,
        web: series(TARGET_TEST_WEB_PORT, TARGET_APP_WEB_PORT_STEP, offset),
        model: TARGET_TEST_MODEL_PORT + offset,
        iam: TARGET_TEST_IAM_PORT + offset,
      },
    }
    if (highest(planned) > TARGET_PORT_MAX) {
      throw new RangeError(`The port offset ${offset} puts a port past ${TARGET_PORT_MAX}`)
    }

    return planned
  }

  const blockOffset: TargetPortsHelper['blockOffset'] = block => {
    if (!isCount(block)) throw new RangeError(`A port block is a non-negative integer, not ${block}`)

    return block * TARGET_PORT_BLOCK
  }

  const appPorts: TargetPortsHelper['appPorts'] = (planned, target) => ({
    api: at(planned.appApi, target.index),
    web: at(planned.appWeb, target.index),
    productionWeb: at(planned.appProductionWeb, target.index),
    testApi: at(planned.test.api, target.index),
    testWeb: at(planned.test.web, target.index),
  })

  const portsOf: TargetPortsHelper['portsOf'] = (planned, maxIndex = TARGET_APP_MAX_INDEX) => {
    const ports = new Set<number>([
      planned.api, planned.web, planned.worker, planned.bootCheck, planned.test.worker, planned.test.model, planned.test.iam,
    ])
    for (let index = 0; index <= maxIndex; index++) {
      const app = appPorts(planned, { index })
      for (const port of [app.api, app.web, app.testApi, app.testWeb]) ports.add(port)
    }

    return [...ports].sort((a, b) => a - b)
  }

  return { plan, blockOffset, appPorts, portsOf }
}

export const targetPortsHelper = createTargetPortsHelper()

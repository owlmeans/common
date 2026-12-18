import { describe, expect, test } from 'bun:test'
import { TARGET_API_PORT, TARGET_BOOTCHECK_PORT, TARGET_WEB_PORT, TARGET_WORKER_PORT } from '../src/slot/consts.js'
import { targetPortsHelper } from '../src/slot/ports.js'
import { TARGET_PORT_BLOCK, TARGET_PORT_MAX } from '../src/slot/ports/consts.js'
import { appMapHelper } from '../src/topology/apps.js'
import {
  TARGET_APP_API_PORT_BASE, TARGET_APP_API_PORT_STEP, TARGET_APP_MAX_INDEX, TARGET_APP_PRODUCTION_WEB_PORT_BASE,
  TARGET_APP_PRODUCTION_WEB_PORT_STEP, TARGET_APP_WEB_PORT_BASE, TARGET_APP_WEB_PORT_STEP, TARGET_PRODUCTION_WEB_PORT,
} from '../src/topology/apps/consts.js'
import * as barrel from '../src/index.js'

/** The port plan of a target run: offset 0 is today's constants exactly; a block shifts every port. */
describe('viable-common - target port plan', () => {
  test('offset 0 is exactly today\'s constants', () => {
    const plan = targetPortsHelper.plan()
    expect(targetPortsHelper.plan(0)).toEqual(plan)
    expect(plan.offset).toBe(0)
    expect(plan.api).toBe(TARGET_API_PORT)
    expect(plan.web).toBe(TARGET_WEB_PORT)
    expect(plan.worker).toBe(TARGET_WORKER_PORT)
    expect(plan.bootCheck).toBe(TARGET_BOOTCHECK_PORT)
    expect(plan.productionWeb).toBe(TARGET_PRODUCTION_WEB_PORT)
    expect(plan.appApi).toEqual({ base: TARGET_APP_API_PORT_BASE, step: TARGET_APP_API_PORT_STEP })
    expect(plan.appWeb).toEqual({ base: TARGET_APP_WEB_PORT_BASE, step: TARGET_APP_WEB_PORT_STEP })
    expect(plan.appProductionWeb).toEqual({ base: TARGET_APP_PRODUCTION_WEB_PORT_BASE, step: TARGET_APP_PRODUCTION_WEB_PORT_STEP })
    expect([plan.api, plan.web, plan.worker, plan.bootCheck, plan.productionWeb]).toEqual([3000, 5173, 3003, 3100, 8080])
  })

  test('at offset 0 every app gets the app map\'s own ports', () => {
    const plan = targetPortsHelper.plan()
    const map = appMapHelper.defaultFor(['guest', 'user', 'admin', 'operator'])
    map.apps.forEach((app, index) => {
      expect(targetPortsHelper.appPorts(plan, { index }).api).toBe(appMapHelper.apiPort(app))
    })
    expect(targetPortsHelper.appPorts(plan, { index: 0 })).toMatchObject({ api: 3000, web: 5173, productionWeb: 8080 })
    expect(targetPortsHelper.appPorts(plan, { index: 2 })).toMatchObject({ api: 3020, web: 5175, productionWeb: 8082 })
  })

  test('an offset shifts every port, the steps unchanged', () => {
    const base = targetPortsHelper.plan()
    const shifted = targetPortsHelper.plan(targetPortsHelper.blockOffset(3))
    expect(shifted.offset).toBe(3 * TARGET_PORT_BLOCK)
    expect(shifted.api - base.api).toBe(3000)
    expect(shifted.test.iam - base.test.iam).toBe(3000)
    expect(shifted.appApi.step).toBe(base.appApi.step)
    expect(targetPortsHelper.portsOf(shifted)).toEqual(targetPortsHelper.portsOf(base).map(port => port + 3000))
  })

  test('the test stack\'s ports never meet the serving ones, and blocks never share a port', () => {
    const plans = [0, 1, 2, 5].map(block => targetPortsHelper.plan(targetPortsHelper.blockOffset(block)))
    const all = plans.flatMap(plan => targetPortsHelper.portsOf(plan))
    expect(new Set(all).size).toBe(all.length)
    const base = targetPortsHelper.plan()
    const serving = new Set([base.worker, base.bootCheck, ...Array.from({ length: TARGET_APP_MAX_INDEX + 1 }, (_, index) => {
      const app = targetPortsHelper.appPorts(base, { index })
      return [app.api, app.web]
    }).flat()])
    for (let index = 0; index <= TARGET_APP_MAX_INDEX; index++) {
      const app = targetPortsHelper.appPorts(base, { index })
      expect(serving.has(app.testApi)).toBe(false)
      expect(serving.has(app.testWeb)).toBe(false)
    }
    for (const port of [base.test.worker, base.test.model, base.test.iam]) expect(serving.has(port)).toBe(false)
  })

  test('a bad offset or block throws, and so does a plan past the last port', () => {
    for (const bad of [-1, 1.5, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(() => targetPortsHelper.plan(bad)).toThrow(RangeError)
      expect(() => targetPortsHelper.blockOffset(bad)).toThrow(RangeError)
    }
    expect(() => targetPortsHelper.plan(TARGET_PORT_MAX)).toThrow(RangeError)
    const last = Math.floor((TARGET_PORT_MAX - 8089) / TARGET_PORT_BLOCK)
    expect(() => targetPortsHelper.plan(targetPortsHelper.blockOffset(last))).not.toThrow()
    expect(() => targetPortsHelper.plan(targetPortsHelper.blockOffset(last + 1))).toThrow(RangeError)
  })

  test('the plan is plain data and exported through the barrel', () => {
    const plan = targetPortsHelper.plan(2000)
    expect(JSON.parse(JSON.stringify(plan))).toEqual(plan)
    expect(barrel.targetPortsHelper).toBe(targetPortsHelper)
    expect(barrel.TARGET_PORT_BLOCK).toBe(TARGET_PORT_BLOCK)
  })
})

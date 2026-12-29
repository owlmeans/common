import { describe, expect, test } from 'bun:test'
import { makeFlowModel } from '@owlmeans/flow'
import type { ShallowFlow } from '@owlmeans/flow'
import type { Resource } from '@owlmeans/resource'
import { flowLandingOf } from '../src/landing.js'
import { FLOW_STATE, LANDING_CARRIES_PARAMS, RESUME_FLOW } from '../src/consts.js'
import type { SuspendedLandingRecord } from '../src/types.js'
import { makeTestContext } from './context.js'

const testFlow: ShallowFlow = {
  flow: 'test-landing',
  initialStep: 'a',
  steps: {
    a: {
      index: 0, step: 'a', service: '', initial: true,
      transitions: { next: { transition: 'next', step: 'b' } },
    },
    b: {
      index: 1, step: 'b', service: '', module: 'target-entrypoint',
      transitions: {},
    },
    dead: {
      // No transitions and no `module` — used to exercise the two ways suspending can fail.
      index: 2, step: 'dead', service: '', transitions: {},
    },
  },
}

describe('suspendFlow / resumeSuspendedFlow', () => {
  test('suspends the flow model\'s NEXT destination and resumes it once, with its payload', async () => {
    const context = makeTestContext()
    const model = await makeFlowModel(testFlow)
    model.updatePayload({ ref: 'abc-123' })

    expect(await flowLandingOf(context).suspendFlow(model, { expiresAt: Date.now() + 60_000 })).toBe(true)

    const landing = await flowLandingOf(context).resumeSuspendedFlow()
    expect(landing).toEqual({ entrypoint: 'target-entrypoint', query: { ref: 'abc-123' } })
  })

  test('resuming is single-use — a second call finds nothing', async () => {
    const context = makeTestContext()
    const model = await makeFlowModel(testFlow)
    await flowLandingOf(context).suspendFlow(model, { expiresAt: Date.now() + 60_000 })

    await flowLandingOf(context).resumeSuspendedFlow()
    expect(await flowLandingOf(context).resumeSuspendedFlow()).toBeNull()
  })

  test('an expired landing resumes to nothing', async () => {
    const context = makeTestContext()
    const model = await makeFlowModel(testFlow)
    await flowLandingOf(context).suspendFlow(model, { expiresAt: Date.now() - 1 })

    expect(await flowLandingOf(context).resumeSuspendedFlow()).toBeNull()
  })

  test('a step with no forward transition suspends nothing', async () => {
    const context = makeTestContext()
    const deadModel = await makeFlowModel(testFlow)
    // Stand the model on the dead-end step directly — it declares no transitions, so `next()`
    // has nothing to offer and suspending must decline rather than persist a landing to nowhere.
    deadModel.setState({ ...deadModel.state(), step: 'dead' })

    expect(await flowLandingOf(context).suspendFlow(deadModel, { expiresAt: Date.now() + 60_000 })).toBe(false)
    expect(await flowLandingOf(context).resumeSuspendedFlow()).toBeNull()
  })

  test('with no FLOW_STATE resource registered, both are safe no-ops', async () => {
    const context = makeTestContext(false)
    const model = await makeFlowModel(testFlow)

    expect(await flowLandingOf(context).suspendFlow(model, { expiresAt: Date.now() + 60_000 })).toBe(false)
    expect(await flowLandingOf(context).resumeSuspendedFlow()).toBeNull()
  })
})

describe('suspendLanding / discardSuspendedLanding', () => {
  test('parks a known destination in the record resumeSuspendedFlow reads, once', async () => {
    const context = makeTestContext()

    expect(await flowLandingOf(context).suspendLanding({ entrypoint: 'guarded-screen', query: {} }, { expiresAt: Date.now() + 60_000 })).toBe(true)

    expect(await flowLandingOf(context).resumeSuspendedFlow()).toEqual({ entrypoint: 'guarded-screen', query: {} })
    expect(await flowLandingOf(context).resumeSuspendedFlow()).toBeNull()
  })

  test('the later write replaces a landing a flow suspended earlier', async () => {
    const context = makeTestContext()
    await flowLandingOf(context).suspendFlow(await makeFlowModel(testFlow), { expiresAt: Date.now() + 60_000 })
    await flowLandingOf(context).suspendLanding({ entrypoint: 'guarded-screen', query: {} }, { expiresAt: Date.now() + 60_000 })

    expect(await flowLandingOf(context).resumeSuspendedFlow()).toEqual({ entrypoint: 'guarded-screen', query: {} })
  })

  test('a discarded landing resumes to nothing', async () => {
    const context = makeTestContext()
    await flowLandingOf(context).suspendLanding({ entrypoint: 'guarded-screen', query: {} }, { expiresAt: Date.now() + 60_000 })
    await flowLandingOf(context).discardSuspendedLanding()

    expect(await flowLandingOf(context).resumeSuspendedFlow()).toBeNull()
  })

  test('with no FLOW_STATE resource registered, both are safe no-ops', async () => {
    const context = makeTestContext(false)

    expect(await flowLandingOf(context).suspendLanding({ entrypoint: 'guarded-screen', query: {} }, { expiresAt: Date.now() + 60_000 })).toBe(false)
    await flowLandingOf(context).discardSuspendedLanding()
    expect(await flowLandingOf(context).resumeSuspendedFlow()).toBeNull()
  })
})

describe('settled', () => {
  /** A storage whose write ends when the test says so. */
  const held = (): [ReturnType<typeof makeTestContext>, () => void] => {
    const context = makeTestContext(true, { store: 'client-flow-settled' })
    const resource = context.resource<Resource<SuspendedLandingRecord>>(FLOW_STATE)
    const save = resource.save.bind(resource)
    let release = (): void => undefined
    const gate = new Promise<void>(resolve => { release = resolve })
    resource.save = async (...args) => { await gate; return await save(...args) }

    return [context, release]
  }

  test('waits for a landing nobody awaited, one a flow is still being built for included', async () => {
    const [context, release] = held()
    void makeFlowModel(testFlow).then(async model => await flowLandingOf(context).suspendFlow(model, { expiresAt: Date.now() + 60_000 }))
    let left = false
    const leaving = flowLandingOf(context).settled().then(() => { left = true })

    await new Promise(resolve => setTimeout(resolve, 20))
    expect(left).toBe(false)
    release()
    await leaving
    expect(await flowLandingOf(context).resumeSuspendedFlow()).toEqual({ entrypoint: 'target-entrypoint', query: {} })
  })

  test('a failed write and none at all hold nobody back', async () => {
    const context = makeTestContext()
    await flowLandingOf(context).settled()
    context.resource<Resource<SuspendedLandingRecord>>(FLOW_STATE).save = async () => { throw new Error('quota') }
    const parked = flowLandingOf(context).suspendLanding({ entrypoint: 'guarded-screen', query: {} }, { expiresAt: Date.now() + 60_000 })
      .catch(() => false)

    await flowLandingOf(context).settled()
    expect(await parked).toBe(false)
  })
})

describe('a landing with path parameters', () => {
  test('parks and resumes the screen with its parameters and its query', async () => {
    const context = makeTestContext(true, { store: 'client-flow-params' })
    const landing = { entrypoint: 'record-screen', params: { id: 'r 7' }, query: { tab: 'notes' } }

    expect(await flowLandingOf(context).suspendLanding(landing, { expiresAt: Date.now() + 60_000 })).toBe(true)

    expect(await flowLandingOf(context).resumeSuspendedFlow()).toEqual(landing)
    expect(await flowLandingOf(context).resumeSuspendedFlow()).toBeNull()
  })

  test('a landing without parameters resumes without a `params` member', async () => {
    const context = makeTestContext(true, { store: 'client-flow-params' })
    await flowLandingOf(context).suspendLanding({ entrypoint: 'guarded-screen', params: {}, query: {} }, { expiresAt: Date.now() + 60_000 })

    const landing = await flowLandingOf(context).resumeSuspendedFlow()
    expect(landing).toEqual({ entrypoint: 'guarded-screen', query: {} })
    expect(landing != null && 'params' in landing).toBe(false)
  })

  test('an expired landing with parameters resumes to nothing', async () => {
    const context = makeTestContext(true, { store: 'client-flow-params' })
    await flowLandingOf(context).suspendLanding(
      { entrypoint: 'record-screen', params: { id: 'r-1' }, query: {} }, { expiresAt: Date.now() - 1 }
    )

    expect(await flowLandingOf(context).resumeSuspendedFlow()).toBeNull()
  })
})

describe('one record per application of an origin', () => {
  const STORE = 'client-flow-origin'
  const inFuture = (): { expiresAt: number } => ({ expiresAt: Date.now() + 60_000 })
  const raw = (context: ReturnType<typeof makeTestContext>) =>
    context.resource<Resource<SuspendedLandingRecord>>(FLOW_STATE)

  test('the application at the root keeps the old record id; one under a base keeps its own', async () => {
    const root = makeTestContext(true, { store: STORE })
    const admin = makeTestContext(true, { store: STORE, base: '/admin' })
    await flowLandingOf(root).suspendLanding({ entrypoint: 'web:projects', query: {} }, inFuture())
    await flowLandingOf(admin).suspendLanding({ entrypoint: 'admin:backoffice', query: {} }, inFuture())

    expect((await raw(root).load(RESUME_FLOW))?.entrypoint).toBe('web:projects')
    expect((await raw(root).load(`${RESUME_FLOW}:/admin`))?.entrypoint).toBe('admin:backoffice')

    await flowLandingOf(root).discardSuspendedLanding()
    await flowLandingOf(admin).discardSuspendedLanding()
    expect(await raw(root).load(RESUME_FLOW)).toBeNull()
    expect(await raw(root).load(`${RESUME_FLOW}:/admin`)).toBeNull()
  })

  test('an application under a base never reads the root application\'s landing, and the root never reads its', async () => {
    const root = makeTestContext(true, { store: STORE })
    const admin = makeTestContext(true, { store: STORE, base: '/admin' })

    await flowLandingOf(root).suspendLanding({ entrypoint: 'web:projects-projects', query: {} }, inFuture())
    // The admin app's dispatcher finishes a sign-in: nothing of its own was parked.
    expect(await flowLandingOf(admin).resumeSuspendedFlow()).toBeNull()
    // …and the root app's landing is still there for the root app.
    expect(await flowLandingOf(root).resumeSuspendedFlow()).toEqual({ entrypoint: 'web:projects-projects', query: {} })

    await flowLandingOf(admin).suspendLanding({ entrypoint: 'admin:record', params: { id: '9' }, query: {} }, inFuture())
    expect(await flowLandingOf(root).resumeSuspendedFlow()).toBeNull()
    expect(await flowLandingOf(admin).resumeSuspendedFlow()).toEqual({ entrypoint: 'admin:record', params: { id: '9' }, query: {} })
  })

  test('each application discards only its own landing', async () => {
    const root = makeTestContext(true, { store: STORE })
    const admin = makeTestContext(true, { store: STORE, base: '/admin' })
    await flowLandingOf(root).suspendLanding({ entrypoint: 'web:projects', query: {} }, inFuture())
    await flowLandingOf(admin).suspendLanding({ entrypoint: 'admin:backoffice', query: {} }, inFuture())

    await flowLandingOf(admin).discardSuspendedLanding()
    expect(await flowLandingOf(admin).resumeSuspendedFlow()).toBeNull()
    expect(await flowLandingOf(root).resumeSuspendedFlow()).toEqual({ entrypoint: 'web:projects', query: {} })
  })

  test('the base is read normalized — `admin/` and `/admin` are one application', async () => {
    const written = makeTestContext(true, { store: STORE, base: 'admin/' })
    const read = makeTestContext(true, { store: STORE, base: '/admin' })
    await flowLandingOf(written).suspendLanding({ entrypoint: 'admin:backoffice', query: {} }, inFuture())

    expect(await flowLandingOf(read).resumeSuspendedFlow()).toEqual({ entrypoint: 'admin:backoffice', query: {} })
  })

  test('a record a previous build saved under the shared id is read by the root application only', async () => {
    const root = makeTestContext(true, { store: STORE })
    const admin = makeTestContext(true, { store: STORE, base: '/admin' })
    // What a build before per-application records left behind: one record, the old id, no `params`.
    await raw(root).save({ id: RESUME_FLOW, entrypoint: 'web:projects-projects', query: {}, expiresAt: Date.now() + 60_000 })

    expect(await flowLandingOf(admin).resumeSuspendedFlow()).toBeNull()
    expect(await raw(root).load(RESUME_FLOW)).not.toBeNull()
    expect(await flowLandingOf(root).resumeSuspendedFlow()).toEqual({ entrypoint: 'web:projects-projects', query: {} })
  })

  test('the marker says this line carries parameters and keeps a record per application', () => {
    expect(LANDING_CARRIES_PARAMS).toBe(true)
  })
})

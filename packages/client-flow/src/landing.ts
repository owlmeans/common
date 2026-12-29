import { clientBaseOf } from '@owlmeans/client'
import type { ClientContext } from '@owlmeans/client'
import type { ClientConfig } from '@owlmeans/client-context'
import type { ClientResource } from '@owlmeans/client-resource'
import { memoHelper } from '@owlmeans/context'
import type { FlowModel } from '@owlmeans/flow'
import { FLOW_STATE, RESUME_FLOW } from './consts.js'
import { LANDING_SETTLE_LIMIT } from './consts.local.js'
import type { SuspendedLanding, SuspendedLandingRecord } from './types.js'
import type { FlowLandingHelper } from './landing/types.js'

/** The landings being written in this document, whichever context asked: they all go to the origin's one storage. */
const writes = new Set<Promise<unknown>>()

export const makeFlowLandingHelper = <C extends ClientConfig, T extends ClientContext<C>>(
  context: T
): FlowLandingHelper => {
  const landingResource = (): ClientResource<SuspendedLandingRecord> | null =>
    context.hasResource(FLOW_STATE) ? context.resource<ClientResource<SuspendedLandingRecord>>(FLOW_STATE) : null

  /**
   * This application's record: `RESUME_FLOW` at the root, `RESUME_FLOW:<base>` under a base — read
   * on every call, as the base itself is. The storage is the origin's, shared by every application on
   * it, so each keeps its own landing and never reads one another application saved.
   */
  const recordId = (): string => {
    const base = clientBaseOf(context).base()

    return base === '' ? RESUME_FLOW : `${RESUME_FLOW}:${base}`
  }

  const suspendFlow = async (model: FlowModel, opts: { expiresAt: number }): Promise<boolean> => {
    const resource = landingResource()
    if (resource == null) return false

    let destinationModule: string | undefined
    try {
      const transition = model.next()
      destinationModule = model.step(transition.step).module
    } catch {
      return false
    }
    if (destinationModule == null) return false

    return await suspendLanding({ entrypoint: destinationModule, query: model.payload() }, opts)
  }

  const suspendLanding = async (landing: SuspendedLanding, opts: { expiresAt: number }): Promise<boolean> => {
    const resource = landingResource()
    if (resource == null) return false

    const params = landing.params != null && Object.keys(landing.params).length > 0 ? { ...landing.params } : undefined
    const write = resource.save({
      id: recordId(), entrypoint: landing.entrypoint, ...(params != null ? { params } : {}),
      query: landing.query, expiresAt: opts.expiresAt,
    })
    writes.add(write)
    try {
      await write
    } finally {
      writes.delete(write)
    }

    return true
  }

  const settled = async (): Promise<void> => {
    // A caller that builds its flow first starts the write a few microtasks after it asked for it.
    await new Promise(resolve => setTimeout(resolve, 0))
    if (writes.size === 0) return

    let timer: ReturnType<typeof setTimeout> | undefined
    await Promise.race([
      Promise.allSettled([...writes]), new Promise(resolve => { timer = setTimeout(resolve, LANDING_SETTLE_LIMIT) }),
    ])
    clearTimeout(timer)
  }

  const discardSuspendedLanding = async (): Promise<void> => {
    const resource = landingResource()
    if (resource == null) return

    await resource.delete(recordId()).catch(() => undefined)
  }

  const resumeSuspendedFlow = async (): Promise<SuspendedLanding | null> => {
    const resource = landingResource()
    if (resource == null) return null

    const id = recordId()
    let record: SuspendedLandingRecord | null
    try {
      record = await resource.load(id)
    } catch {
      return null
    }
    if (record == null) return null

    await resource.delete(id).catch(() => undefined)
    if (record.expiresAt < Date.now()) return null

    const params = record.params != null && typeof record.params === 'object' && Object.keys(record.params).length > 0
      ? record.params : undefined

    return { entrypoint: record.entrypoint, ...(params != null ? { params } : {}), query: record.query }
  }

  return { suspendFlow, suspendLanding, settled, discardSuspendedLanding, resumeSuspendedFlow }
}

export const flowLandingOf = memoHelper.oncePer(makeFlowLandingHelper)

/** @deprecated compat:factory-refactor — use `flowLandingOf(context).suspendFlow(…)` */
export const suspendFlow = <C extends ClientConfig, T extends ClientContext<C>>(
  context: T, model: FlowModel, opts: { expiresAt: number }
): Promise<boolean> => flowLandingOf(context).suspendFlow(model, opts)

/** @deprecated compat:factory-refactor — use `flowLandingOf(context).resumeSuspendedFlow()` */
export const resumeSuspendedFlow = <C extends ClientConfig, T extends ClientContext<C>>(
  context: T
): Promise<SuspendedLanding | null> => flowLandingOf(context).resumeSuspendedFlow()

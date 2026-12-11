import { bindAll } from '@owlmeans/client-entrypoint'
import { createLazyService, MiddlewareStage, MiddlewareType } from '@owlmeans/context'
import type { EntrypointTree } from '@owlmeans/entrypoint'
import {
  appSchemaHelper, DEFAULT_PLUGIN_ORDER, makeSchemaRegistry, PLANNING_SERVICE, PlanningUnsupported,
} from '@owlmeans/planning'
import type { PlanningAppDeclarations, PlanningFacade, PlanningPlugin, PlanningSchemaRegistry, PlanningScope } from '@owlmeans/planning'
import { makeRemoteCommitSource } from './commits.js'
import { makeRemoteDefinitions } from './definitions.js'
import { makeRemoteFacade } from './facade.js'
import { planningContextOf } from './helper.js'
import { makePlanningClientLifecycle } from './lifecycle.js'
import type {
  Config, Context, PlanningClientOptions, PlanningClientService, PlanningRequestDefaults, WithPlanningClient,
} from './types.js'

/**
 * The client planning service: a remote facade factory under the SAME alias the server registers
 * its service under, so `context.planning().for(scope)` is one call on both sides.
 *
 * What only a server can do is refused rather than faked: a client runs no middleware and folds
 * nothing, so `store()`, `committed()` and a plugin carrying hooks or a store answer
 * `PlanningUnsupported`. A plugin carrying only schemas is accepted — it layers over the server's
 * bundle (its `schemas.app` merged over the served declarations, in plugin order).
 */
export const makePlanningClientService = <C extends Config, T extends Context<C>>(
  context: T, options: PlanningClientOptions
): PlanningClientService => {
  const feeds = new Set<import('./types.js').PlanningFeed>()
  const registry = makeSchemaRegistry()
  const plugins: PlanningPlugin[] = []
  const stores = () => planningContextOf(context).stores()
  const lifecycle = makePlanningClientLifecycle({ scopeKey: options.scopeKey, clear: async () => {
    const mirrors = stores()
    if (mirrors != null) for (const resource of Object.values(mirrors)) {
      const rows = await resource.list({}, { size: 0 })
      for (const row of rows.items) await resource.delete(row.id!)
    }
  } })
  const scopeKey = lifecycle.key

  const commits = makeRemoteCommitSource(context, options.protocols, {
    socket: options.socket, poll: options.poll, timeout: options.timeout, stores, lifecycle,
  })

  // The application's declarations the server served — what every client plugin's `app` merges over.
  let served: PlanningAppDeclarations | undefined
  const layerPlugins = (): void => {
    registry.registerApp(appSchemaHelper.merge([served, ...plugins.map(plugin => plugin.schemas?.app)]))
    plugins.forEach(plugin => {
      plugin.schemas?.assigneeTypes?.forEach(registry.registerAssigneeType)
      plugin.schemas?.flows?.forEach(registry.registerFlow)
      plugin.schemas?.types?.forEach(registry.registerType)
    })
  }

  let loadedKey = scopeKey()
  let loaded = false
  let loading: Promise<PlanningSchemaRegistry> | null = null

  const loadSchemas: PlanningClientService['loadSchemas'] = async opts => {
    const key = scopeKey()
    if (loadedKey !== key) { loaded = false; loading = null; definitions?.invalidate(); loadedKey = key }
    if (loaded && opts?.force !== true) {
      return registry
    }
    if (loading == null || opts?.force === true) {
      const attempt = lifecycle.run(async operation => {
        const bundle = await operation.wait(context.entrypoint(options.protocols.schema.list).call({ timeout: options.timeout, signal: operation.signal }))
        operation.check()
        registry.load(bundle)
        served = registry.app()
        layerPlugins()
        loaded = true

        return registry
      })
      loading = attempt
      // A failed load is forgotten, so the next caller asks again instead of inheriting the error.
      attempt.catch(() => {
        if (loading === attempt) {
          loading = null
        }
      })
    }

    return await loading
  }

  // A write of data-defined schemas moves the organization's bundle too: the next `model()` reloads it.
  const definitions = options.protocols.schema.define == null
    ? undefined
    : makeRemoteDefinitions(context, options.protocols, { lifecycle, timeout: options.timeout, onWrite: () => { loaded = false; loading = null } })

  const facadeFor = (scope: Partial<PlanningScope> | undefined, request?: PlanningRequestDefaults): PlanningFacade =>
    makeRemoteFacade(context, options.protocols, { ...options.scope, ...scope }, {
      commits, schemas: registry, loadSchemas, scopeKey, lifecycle, timeout: options.timeout, stores,
      ...(definitions != null ? { definitions } : {}),
      ...(request != null ? { request } : {}),
    })

  // The default scope's facades are kept, one per set of request defaults: a poll asks every tick.
  const fallbacks = new Map<string, PlanningFacade>()
  const fallbackFor = (request?: PlanningRequestDefaults): PlanningFacade => {
    const key = JSON.stringify({ poll: request?.poll, retry: request?.retry })
    let facade = fallbacks.get(key)
    if (facade == null) {
      facade = facadeFor({}, request)
      fallbacks.set(key, facade)
    }
    return facade
  }
  lifecycle.onInvalidate(async () => {
    const stopping = [...feeds]
    feeds.clear()
    loaded = false; loading = null; definitions?.invalidate()
    registry.load({ version: 1, types: [], flows: [] }); served = undefined; layerPlugins()
    await Promise.all(stopping.map(async feed => await feed.stop()))
  })

  // Lazy, like the server's host: `context.planning()` answers before the context initializes.
  return createLazyService<PlanningClientService>(PLANNING_SERVICE, {
    schemas: registry,
    lifecycle,
    scopeKey,
    registerFeed: feed => { feeds.add(feed); return () => { feeds.delete(feed) } },

    commits,

    loadSchemas,

    use: plugin => {
      if (plugin.before != null || plugin.after != null || plugin.store != null || plugin.mintCode != null) {
        throw new PlanningUnsupported(`client:plugin:${plugin.name}`)
      }
      if (plugin.schemas?.app != null) {
        appSchemaHelper.assertDeclarations(plugin.schemas.app)
      }
      const existing = plugins.findIndex(candidate => candidate.name === plugin.name)
      if (existing >= 0) {
        plugins.splice(existing, 1)
      }
      plugins.push(plugin)
      plugins.sort((left, right) => (left.order ?? DEFAULT_PLUGIN_ORDER) - (right.order ?? DEFAULT_PLUGIN_ORDER))
      layerPlugins()
    },

    plugins: () => [...plugins],

    store: () => {
      throw new PlanningUnsupported('client:store')
    },

    for: (scope, request) => scope == null ? fallbackFor(request) : facadeFor(scope, request),

    committed: async () => {
      throw new PlanningUnsupported('client:committed')
    },

    close: lifecycle.close,

    ...(definitions != null ? { definitions } : {}),
  })
}

/**
 * Wire the planning client into a client context: bind the protocol tree as client entrypoints
 * (unless `bind: false`), register the service under `PLANNING_SERVICE`, and add
 * `context.planning()`.
 *
 * The tree must be the one the server mounted — the same `makePlanningProtocols` options, alias for
 * alias. When its commit feed hangs under a `socketBase`, that base belongs to the host and must be
 * bound by the host too: a parent a registry cannot resolve fails the whole context at init.
 *
 * The schema bundle is fetched in the background once the context is READY, and a failure there is
 * swallowed — a browser that is not signed in yet cannot read it, and a context must not fail over
 * data it can fetch later. `model()` and `loadSchemas()` load it on first use regardless.
 */
export const appendPlanningClient = <C extends Config, T extends Context<C>>(
  context: T, options: PlanningClientOptions
): T & WithPlanningClient => {
  const ctx = context as T & WithPlanningClient

  if (options.bind !== false) {
    ctx.registerEntrypoints(bindAll(options.protocols as unknown as EntrypointTree))
  }

  const service = makePlanningClientService<C, T>(context, options)
  ctx.registerService(service)
  ctx.planning = () => ctx.service<PlanningClientService>(PLANNING_SERVICE)

  if (options.schemas !== false) {
    ctx.registerMiddleware({
      type: MiddlewareType.Context,
      stage: MiddlewareStage.Ready,
      apply: async () => {
        try {
          await service.loadSchemas()
        } catch {
          // Best effort by design — see above.
        }
      },
    })
  }

  return ctx
}

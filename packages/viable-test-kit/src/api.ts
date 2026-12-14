import { authMiddleware, DEFAULT_GUARD } from '@owlmeans/auth-common'
import { makeClientContext } from '@owlmeans/client-context'
import type { ClientConfig, ClientContext } from '@owlmeans/client-context'
import { bind } from '@owlmeans/client-entrypoint'
import type { ClientProtocolEntrypoint } from '@owlmeans/client-entrypoint'
import { AppType } from '@owlmeans/context'
import { protocols } from '@owlmeans/entrypoint'
import type { EntrypointProtocolDeclaration, EntrypointTree } from '@owlmeans/entrypoint'
import type { TestStackApp } from '@owlmeans/viable-common'
import { createProbeGuard } from './api/guard.js'
import { TEST_API_BACKEND_SERVICE, TEST_API_CLIENT_SERVICE, TEST_API_STATUS_PREFIX } from './api/consts.js'
import { TEST_API_ALL_APPS } from './api/consts.local.js'
import type { TestApiClient, TestApiKit, TestApiKitOptions } from './api/types.js'
import { testEnvHelper } from './env.js'
import { TestKitMisconfigured } from './errors.js'
import { PROBE_ENTITY_PREFIX } from './probe/consts.js'
import { personaHelper } from './personas.js'
import { probeHelper } from './probe.js'
import type { ProbeClaimInput } from './probe/types.js'

/** The api part of a test kit, over the apps, probe and personas its options read. */
export const makeTestApiKit = (opts: TestApiKitOptions): TestApiKit => {
  const trees = new Map<string, EntrypointTree[]>()
  /**
   * The apps each declaration was given for — keyed by the declaration OBJECT: two apps' trees reuse alias strings
   * (`api:shift:list` in main's and in checkin's), and only the object says whose a call is.
   */
  const served = new WeakMap<EntrypointProtocolDeclaration, Set<string>>()

  const listOf = (value: EntrypointTree | readonly EntrypointTree[]): EntrypointTree[] =>
    Array.isArray(value) ? [...value as readonly EntrypointTree[]] : [value as EntrypointTree]

  const use: TestApiKit['use'] = (value, app) => {
    const key = app ?? TEST_API_ALL_APPS
    const list = listOf(value)
    trees.set(key, [...(trees.get(key) ?? []), ...list])
    // A tree given for every app records no app and erases none: a test re-`use`-ing an app's tree keeps it that app's.
    if (app == null || app === '') return
    for (const tree of list) {
      for (const declaration of protocols(tree)) served.set(declaration, (served.get(declaration) ?? new Set<string>()).add(app))
    }
  }

  /** The apps a declaration was given for, when there are any — what a misrouted call's message names. */
  const servedNote = (protocol: EntrypointProtocolDeclaration, used: string): string => {
    const apps = [...served.get(protocol) ?? []]

    return apps.length > 0 && !apps.includes(used) ? `; registered for app ${apps.join(', ')}` : ''
  }

  if (opts.protocols != null) use(opts.protocols)

  /** The backend declarations of an app's trees and every ancestor they hang under. */
  const declarationsOf = (app: string): EntrypointProtocolDeclaration[] => {
    const all = new Map<string, EntrypointProtocolDeclaration>()
    for (const tree of [...(trees.get(TEST_API_ALL_APPS) ?? []), ...(trees.get(app) ?? [])]) {
      for (const declaration of protocols(tree)) all.set(declaration.alias, declaration)
    }
    const kept = new Map<string, EntrypointProtocolDeclaration>()
    const keep = (declaration: EntrypointProtocolDeclaration): void => {
      if (kept.has(declaration.alias)) return
      kept.set(declaration.alias, declaration)
      const parent = declaration.route.route.parent
      const ancestor = parent != null ? all.get(parent) : undefined
      if (ancestor != null) keep(ancestor)
    }
    for (const declaration of all.values()) {
      if (declaration.route.route.type !== AppType.Frontend) keep(declaration)
    }

    return [...kept.values()]
  }

  const contextOf = async (app: TestStackApp, header: (() => string) | null): Promise<ClientContext<ClientConfig>> => {
    const url = new URL(app.apiUrl)
    const declarations = declarationsOf(app.name)
    const backend = {
      type: AppType.Backend,
      host: url.hostname,
      ...(url.port !== '' ? { port: Number(url.port) } : {}),
      ...(url.pathname.replace(/^\/+|\/+$/g, '') !== '' ? { base: url.pathname.replace(/^\/+|\/+$/g, '') } : {}),
      secure: url.protocol === 'https:',
      // The route resolver speaks plain http only to a host named as the service's internal one.
      ...(url.protocol === 'http:' ? { internalHost: url.hostname } : {}),
    }
    // A route that names its service reaches the same api: every name it uses is this app's backend.
    const named = new Set(declarations.map(declaration => declaration.route.route.service)
      .filter((service): service is string => service != null && service !== '' && service !== TEST_API_CLIENT_SERVICE))
    const cfg = {
      ready: false,
      service: TEST_API_CLIENT_SERVICE,
      type: AppType.Frontend,
      layer: undefined,
      services: {
        [TEST_API_BACKEND_SERVICE]: { service: TEST_API_BACKEND_SERVICE, ...backend, default: true },
        ...Object.fromEntries([...named].map(service => [service, { service, ...backend }])),
      },
    } as unknown as ClientConfig
    const context = makeClientContext(cfg) as ClientContext<ClientConfig>
    const guards = new Set<string>([DEFAULT_GUARD, ...declarations.flatMap(declaration => declaration.guards)])
    for (const alias of guards) context.registerService(createProbeGuard(alias, header))
    context.registerMiddleware(authMiddleware)
    context.registerEntrypoints(declarations.map(declaration => bind(declaration)))
    await context.configure().init()

    return context
  }

  /**
   * A client of `appName`'s api (the stack's first when absent). `chosen` — the test named the app itself: every call
   * goes there. Otherwise a call of a declaration given for exactly one OTHER app (`use(tree, app)`) goes to that app's
   * api, as the same persona in the same organization with the same permissions.
   */
  const client = (persona: string | null, appName: string | undefined, claim: ProbeClaimInput | null, chosen: boolean): TestApiClient => {
    const app = testEnvHelper.app(opts.apps(), appName)
    const header = claim == null
      ? null
      : () => {
          const probe = opts.probe()
          if (probe == null) {
            throw new TestKitMisconfigured('a signed-in persona needs the probe ticket: VIABLE_TEST_PROBE_TICKET is not set')
          }

          return probe.header(claim)
        }
    const built = new Map<string, Promise<ClientContext<ClientConfig>>>()
    const contextFor = async (target: TestStackApp): Promise<ClientContext<ClientConfig>> => {
      const held = built.get(target.name) ?? contextOf(target, header)
      built.set(target.name, held)

      return await held
    }
    const context = async (): Promise<ClientContext<ClientConfig>> => await contextFor(app)

    const targetOf = (protocol: EntrypointProtocolDeclaration): TestStackApp => {
      const apps = served.get(protocol)
      if (chosen || apps == null || apps.size !== 1 || apps.has(app.name)) return app

      return testEnvHelper.app(opts.apps(), [...apps][0])
    }

    const call: TestApiClient['call'] = async (protocol, ...args) => {
      const target = targetOf(protocol)
      const ready = await contextFor(target)
      if (!ready.hasEntrypoint(protocol.alias)) {
        throw new TestKitMisconfigured(`entrypoint ${protocol.alias} is not in the protocols the kit was given for app ${target.name}`
          + ` (kit.api.use(...))${servedNote(protocol, target.name)}`)
      }

      // The auth middleware writes the persona's header INTO the request it is given: one request object a test
      // reuses for two personas would carry the first one's identity to the second. Each call sends its own copy.
      const [request, ...rest] = args as unknown[]
      const own = request != null && typeof request === 'object' && !Array.isArray(request)
        ? { ...request as Record<string, unknown>, ...((request as { headers?: unknown }).headers != null ? { headers: { ...(request as { headers: object }).headers } } : {}) }
        : request
      const sent = (request === undefined ? [] : [own, ...rest]) as typeof args

      const entrypoint = ready.entrypoint<ClientProtocolEntrypoint<typeof protocol>>(protocol.alias)
      try {
        return await entrypoint.call(...sent)
      } catch (error) {
        // A refused call names what it sent and where: `api:client:status:404` alone left a slice coder guessing
        // between a missing route, another app's mount and a wrong path for 80 calls (4.5-P2-r5 F1.C5).
        if (error instanceof Error && error.message.startsWith(TEST_API_STATUS_PREFIX)) {
          // The entrypoint resolves the parents and the params into a path; the app's api address goes before it.
          const path = await (entrypoint.url as (...args: unknown[]) => Promise<string>)(...sent).catch(() => protocol.route.route.path)
          const url = /^https?:/.test(path) ? path : `${target.apiUrl.replace(/\/+$/, '')}${path.startsWith('/') ? '' : '/'}${path}`
          error.message = `${error.message} (${protocol.route.route.method ?? 'GET'} ${url}`
            + ` — ${protocol.alias}, as ${persona ?? 'a guest'} on app ${target.name}${servedNote(protocol, target.name)})`
        }
        throw error
      }
    }

    const organization = claim == null ? null : claim.organization ?? PROBE_ENTITY_PREFIX

    return {
      persona,
      app: app.name,
      organization,
      // One the probe refuses (not a probe organization) has no key; its calls are refused by the header.
      organizationKey: organization?.startsWith(PROBE_ENTITY_PREFIX) === true ? probeHelper.organizationKeyOf(organization) : null,
      call,
      context,
    }
  }

  const as: TestApiKit['as'] = (persona, asOpts = {}) => {
    const known = personaHelper.lookup(opts.personas(), persona)
    const key = typeof persona === 'string' ? persona : persona.key
    // The persona's app and the stack's first are defaults, not a choice: only `{ app }` pins every call to one api.
    const chosen = asOpts.app != null && asOpts.app !== ''
    if (known != null && !known.signedIn) return client(null, asOpts.app ?? known.app, null, chosen)

    return client(key, asOpts.app ?? known?.app, {
      persona: key,
      organization: asOpts.organization ?? known?.organization ?? PROBE_ENTITY_PREFIX,
      permissions: asOpts.permissions ?? known?.permissions ?? [],
    }, chosen)
  }

  const guest: TestApiKit['guest'] = (guestOpts = {}) =>
    client(null, guestOpts.app, null, guestOpts.app != null && guestOpts.app !== '')

  const organizationKeyOf: TestApiKit['organizationKeyOf'] = (organization = PROBE_ENTITY_PREFIX) =>
    probeHelper.organizationKeyOf(organization)

  return { use, as, guest, organizationKeyOf }
}

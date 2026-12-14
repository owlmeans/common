import { generateKeyPairSync, randomBytes } from 'node:crypto'
import { AppType, makeBasicContext } from '@owlmeans/context'
import { materializeEntrypoint, openProtocol } from '@owlmeans/entrypoint'
import { IAM_RUNTIME_PATH } from '@owlmeans/iam'
import { IAM_API_METADATA, INTERACTION, INTERACTION_PATH } from '@owlmeans/oidc'
import { frontend, route } from '@owlmeans/route'
import { createOidcProviderService } from '@owlmeans/server-oidc-provider'
import type { KoaContextWithOIDC } from 'oidc-provider'
import {
  IAM_MOCK_ACCOUNT_SERVICE, IAM_MOCK_ADAPTER_SERVICE, IAM_MOCK_ADMIN_PERMISSION, IAM_MOCK_HOST, IAM_MOCK_IAM_SERVICE,
  IAM_MOCK_OIDC_PATH, IAM_MOCK_PERSONA_COOKIE, IAM_MOCK_SERVICE, IAM_MOCK_STATE_VERSION,
} from './consts.js'
import { COOKIE_KEY_COUNT, IAM_MOCK_WEB, RSA_MODULUS_LENGTH, SECTOR_PATH, TOKEN_TTL } from './consts.local.js'
import { makeIamMockDirectory } from './directory.js'
import { IamMockError } from './errors.js'
import { makeIamMockEventLog } from './events.js'
import { makeInteractionRoutes } from './routes/interaction.js'
import { makeRuntimeRoutes } from './routes/runtime.js'
import { makeIamMockAccountService } from './services/account.js'
import { makeIamMockAdapterService } from './services/adapter.js'
import { makeIamMockHttp } from './services/http.js'
import { makeIamMockIamService } from './services/iam.js'
import { makeIamMockStore } from './store.js'
import { makeIamMockSubjects } from './subjects.js'
import type { IamMock, IamMockIdentity, IamMockKeys, StartIamMock } from './types.js'
import { pageUtils } from './utils/page.js'
import { subjectUtils } from './utils/subject.js'
import type { IamMockConfig, IamMockContext } from './mock/types.js'

const freshKeys = (): IamMockKeys => ({
  signing: generateKeyPairSync('rsa', { modulusLength: RSA_MODULUS_LENGTH })
    .privateKey.export({ type: 'pkcs8', format: 'pem' }).toString(),
  cookies: Array.from({ length: COOKIE_KEY_COUNT }, () => randomBytes(32).toString('hex')),
})

/**
 * Start an IAM mock on `127.0.0.1:<port>`: the real `@owlmeans/server-oidc-provider` provider over
 * the mock's own records, its persona picker and the runtime IAM API.
 *
 * Started from a saved {@link IamMockState} (on the port it was saved under), the new instance
 * honours every session, grant and token the earlier one issued.
 */
export const startIamMock: StartIamMock = async opts => {
  const { port, state } = opts
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new IamMockError(`port:${port}`)
  }
  const origin = `http://${IAM_MOCK_HOST}:${port}`
  const issuer = `${origin}/${IAM_MOCK_OIDC_PATH}`
  const runtimeBase = `${origin}${IAM_RUNTIME_PATH}`
  if (state != null && state.version !== IAM_MOCK_STATE_VERSION) {
    throw new IamMockError(`state:version:${state.version}`)
  }
  if (state != null && state.issuer !== issuer) {
    throw new IamMockError(`state:issuer:${state.issuer}`)
  }

  const keys = state?.keys ?? freshKeys()
  const directory = makeIamMockDirectory(state?.directory)
  opts.organizations?.forEach(org => { directory.organizations.ensure(org.id, org.title, org.entityKey) })
  opts.personas?.forEach(persona => { directory.personas.add(persona) })
  opts.clients?.forEach(({ id, ...client }) => { directory.clients.register(id, client) })
  const store = makeIamMockStore(state?.store)
  const events = makeIamMockEventLog(state?.events)
  const subjects = makeIamMockSubjects(directory)

  const service = { host: IAM_MOCK_HOST, port }
  const context: IamMockContext = makeBasicContext<IamMockConfig>({
    ready: false,
    service: IAM_MOCK_SERVICE,
    type: AppType.Backend,
    services: {
      [IAM_MOCK_SERVICE]: { ...service, service: IAM_MOCK_SERVICE, type: AppType.Backend },
      [IAM_MOCK_WEB]: { ...service, service: IAM_MOCK_WEB, type: AppType.Frontend },
    },
    security: { unsecure: true },
    debug: { all: false },
    oidc: {
      clients: [],
      basePath: IAM_MOCK_OIDC_PATH,
      behindProxy: false,
      defaultKeys: { RS256: { pk: keys.signing } },
      accountService: IAM_MOCK_ACCOUNT_SERVICE,
      adapterService: IAM_MOCK_ADAPTER_SERVICE,
      discoveryUris: { [IAM_API_METADATA]: `{{${IAM_MOCK_SERVICE}}}${IAM_RUNTIME_PATH}` },
      customConfiguration: {
        // The platform's provider options: claims in the id_token, one pairwise subject per client.
        conformIdTokenClaims: false,
        subjectTypes: ['pairwise'],
        pairwiseIdentifier: async (_ctx, accountId, client) => subjectUtils.profileIdOf(client.clientId, accountId),
        sectorIdentifierUriValidate: () => false,
        cookies: { keys: keys.cookies },
        ttl: { ...TOKEN_TTL },
        features: {
          introspection: {
            enabled: true,
            allowedPolicy: async (_ctx, client, token) => client.clientId === token.clientId,
          },
          rpInitiatedLogout: {
            enabled: true,
            logoutSource: async (ctx: KoaContextWithOIDC, form: string) => {
              ctx.type = 'html'
              ctx.body = pageUtils.logout(form, ctx.host)
            },
            postLogoutSuccessSource: async (ctx: KoaContextWithOIDC) => {
              ctx.type = 'html'
              ctx.body = pageUtils.loggedOut(ctx.oidc.client?.clientId)
            },
          },
        },
        renderError: async (ctx, out) => {
          ctx.type = 'html'
          ctx.body = pageUtils.message('Sign-in error', [out.error, out.error_description].filter(Boolean).join(': '))
        },
      },
    },
  })

  const deps = { directory, subjects, events, issuer }
  const http = makeIamMockHttp(port)
  const provider = createOidcProviderService()
  const iam = makeIamMockIamService(deps)
  context.registerService(http)
  context.registerService(provider)
  context.registerService(makeIamMockAccountService(deps))
  context.registerService(makeIamMockAdapterService({ directory, store, sector: `https://${IAM_MOCK_HOST}:${port}/${SECTOR_PATH}` }))
  context.registerService(iam)
  context.registerEntrypoint(materializeEntrypoint(openProtocol(route(INTERACTION, INTERACTION_PATH, frontend({ service: IAM_MOCK_WEB })))))
  context.configure()
  await context.init()

  // A restore keeps the permission it was saved with; nothing named, the platform's owner marker.
  const adminPermission = opts.adminPermission ?? state?.adminPermission ?? IAM_MOCK_ADMIN_PERMISSION
  const routeDeps = { provider: () => provider.instance(), directory, subjects, events, iam, adminPermission }
  const interactions = makeInteractionRoutes(routeDeps)
  // Ahead of the provider: it decides which session an authorization request may reuse.
  http.server.use(interactions.switching)
  await provider.update(http)
  interactions.register(http.server)
  makeRuntimeRoutes(routeDeps).register(http.server)

  const oidc = provider.instance()
  oidc.on('grant.success', ctx => {
    events.record({
      kind: 'token',
      ...(ctx.oidc.entities.Grant?.accountId != null ? { persona: ctx.oidc.entities.Grant.accountId } : {}),
      ...(ctx.oidc.client?.clientId != null ? { clientId: ctx.oidc.client.clientId } : {}),
      detail: String(ctx.oidc.params?.grant_type ?? ''),
    })
  })
  oidc.on('end_session.success', ctx => {
    events.record({ kind: 'end-session', ...(ctx.oidc.client?.clientId != null ? { clientId: ctx.oidc.client.clientId } : {}) })
  })

  await http.listen()

  const identities = (webOrigins: string[] = []): IamMockIdentity[] => {
    const hosts = [...new Set([IAM_MOCK_HOST, ...webOrigins.map(web => new URL(web).hostname)])]

    return directory.personas.list().map(persona => {
      const value = encodeURIComponent(persona.id)

      return {
        persona: persona.id,
        label: persona.label,
        email: persona.email,
        name: persona.name ?? persona.label,
        issuer,
        loginHint: persona.id,
        cookie: { name: IAM_MOCK_PERSONA_COOKIE, value, url: origin },
        cookies: hosts.map(domain => ({
          name: IAM_MOCK_PERSONA_COOKIE, value, domain, path: '/', expires: -1,
          httpOnly: false, secure: false, sameSite: 'Lax' as const,
        })),
        ...(persona.app != null ? { app: persona.app } : {}),
      }
    })
  }

  const mock: IamMock = {
    origin,
    issuer,
    runtimeBase,

    clients: {
      register: async (id, client) => {
        const record = directory.clients.register(id, client)

        return { clientId: record.id, secret: record.secret }
      },
      get: id => directory.clients.get(id),
      list: () => directory.clients.list(),
    },

    permissions: {
      register: (clientId, resource, args) => directory.definitions.define(clientId, resource, args).name,
      list: clientId => directory.definitions.list(clientId),
    },

    personas: {
      add: persona => { directory.personas.add(persona) },
      get: ref => directory.personas.get(ref),
      list: () => directory.personas.list(),
      subjectOf: (personaId, clientId) => subjects.profileIdOf(personaId, clientId),
    },

    // The registered service answers its own alias; another alias gets a fresh one over the same records.
    iamService: (alias = IAM_MOCK_IAM_SERVICE) => alias === IAM_MOCK_IAM_SERVICE ? iam : makeIamMockIamService(deps, alias),

    identities,

    events: () => events.list(),

    save: () => ({
      version: IAM_MOCK_STATE_VERSION,
      issuer,
      keys: structuredClone(keys),
      directory: directory.snapshot(),
      store: store.snapshot(),
      events: events.list(),
      adminPermission,
    }),

    stop: async () => {
      await http.close()
    },
  }

  return mock
}

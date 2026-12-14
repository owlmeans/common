import { createHash, randomBytes } from 'node:crypto'
import { AuthRole } from '@owlmeans/auth'
import type { Auth } from '@owlmeans/auth'
import { AppType, makeBasicContext } from '@owlmeans/context'
import type { AbstractRequest } from '@owlmeans/entrypoint'
import type { OidcProviderConfig } from '@owlmeans/oidc'
import type { Resource } from '@owlmeans/resource'
import { AUTH_CACHE } from '@owlmeans/server-auth'
import { makeIamRuntimeClient } from '@owlmeans/server-iam'
import { DEFAULT_ALIAS as OIDC_CLIENT_SERVICE, makeOidcClientService, OIDC_TOKEN_STORE } from '@owlmeans/server-oidc-rp'
import type { Config, Context, OIDCAuthCache, OidcClientService } from '@owlmeans/server-oidc-rp'
import { createStaticResource } from '@owlmeans/static-resource'
import type { IamMock } from '../../src/types.js'
import { CALLBACK, CLIENTS, payloadOf } from './fixtures.js'
import type { AuthorizeOptions, RelyingParty } from './types.js'

let instances = 0

/**
 * A relying party with the real `@owlmeans/server-oidc-rp` client service (openid-client, discovery
 * against the mock) and an in-memory session cache — what a target's server is, minus its routes.
 */
export const makeRelyingParty = async (mock: IamMock): Promise<RelyingParty> => {
  const providers: OidcProviderConfig[] = CLIENTS().map(client => ({
    clientId: client.id, secret: client.secret, discoveryUrl: mock.issuer,
  }))
  const context = makeBasicContext({
    ready: false, service: 'test-iam-rp', type: AppType.Backend, services: {}, debug: { all: false },
    oidc: { providers },
  } as unknown as Config) as unknown as Context
  context.registerResource(createStaticResource(AUTH_CACHE, `test-iam-rp-cache-${++instances}`))
  context.registerService(makeOidcClientService())
  context.configure()
  await context.init()

  const client: RelyingParty['client'] = async clientId => await context.service<OidcClientService>(OIDC_CLIENT_SERVICE).getClient(clientId)

  const authorizationOf: RelyingParty['authorizationOf'] = async (clientId, opts: AuthorizeOptions = {}) => {
    const verifier = randomBytes(32).toString('base64url')
    const url = (await client(clientId)).makeAuthUrl({
      response_type: 'code',
      redirect_uri: CALLBACK(clientId),
      scope: opts.scope ?? 'openid profile email permissions',
      code_challenge: createHash('sha256').update(verifier).digest('base64url'),
      code_challenge_method: 'S256',
      ...(opts.loginHint != null ? { login_hint: opts.loginHint } : {}),
      ...(opts.prompt != null ? { prompt: opts.prompt } : {}),
    })

    return { url, verifier }
  }

  const exchange: RelyingParty['exchange'] = async (clientId, callback, verifier) => {
    const tokens = await (await client(clientId)).grantWithCode(callback.toString(), { pkceCodeVerifier: verifier }, {})

    return { tokens, claims: payloadOf(String(tokens.id_token)) }
  }

  const signIn: RelyingParty['signIn'] = async (agent, clientId, opts) => {
    const { url, verifier } = await authorizationOf(clientId, opts)
    const result = await agent.follow(url, CALLBACK(clientId))
    if (result.callback == null) {
      throw new Error(`no callback: ${result.response?.status} ${result.url}`)
    }
    if (result.callback.searchParams.has('error')) {
      throw new Error(`refused: ${result.callback.searchParams.get('error')}`)
    }

    return await exchange(clientId, result.callback, verifier)
  }

  const runtimeOf: RelyingParty['runtimeOf'] = async (clientId, accessToken) => {
    const session = `session-${randomBytes(8).toString('hex')}`
    await context.resource<Resource<OIDCAuthCache>>(AUTH_CACHE).save({
      id: `${OIDC_TOKEN_STORE}:token:${session}`, client: clientId,
      payload: { access_token: accessToken, token_type: 'Bearer' },
    } as OIDCAuthCache)
    const request = {
      alias: 'test', path: '/', params: {}, query: {}, headers: {},
      auth: {
        type: 'oidc-wrapped-token', token: session, userId: 'subject', role: AuthRole.User, scopes: [],
        isUser: true, createdAt: new Date(),
      } satisfies Auth,
    } as unknown as AbstractRequest

    return makeIamRuntimeClient(context, request)
  }

  return { context, client, authorizationOf, signIn, exchange, runtimeOf }
}

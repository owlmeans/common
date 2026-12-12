import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { provideResponse, type AbstractRequest } from '@owlmeans/entrypoint'
import { RouteMethod } from '@owlmeans/route'
import { BED255_AUTH_SCHEME, DEF_AUTH_SRV } from '@owlmeans/auth-common'
import { createApiService } from '../src/service.js'
import { ServerAuthError } from '../src/errors.js'

/**
 * What a 401 does to the caller's session. Only a request that presented a session credential ends
 * the session; a refused service signature does not, and a server context — whose `auth` alias is
 * the bearer guard, with no session to update — is left alone.
 */
describe('a 401 and the caller\'s session', () => {
  let server: ReturnType<typeof Bun.serve>

  beforeAll(() => {
    server = Bun.serve({ port: 0, fetch: async () => new Response('', { status: 401 }) })
  })

  afterAll(() => { server.stop(true) })

  const call = async (authorization: string, auth: object): Promise<unknown> => {
    const client = createApiService('session-client')
    client.ctx = {
      cfg: { service: 'api-tests', security: { unsecure: true }, services: {} },
      entrypoint: () => ({
        alias: 'guarded',
        route: { route: { method: RouteMethod.GET } },
        path: () => '/guarded',
        address: () => ({ host: '127.0.0.1', port: server.port, secure: false }),
      }),
      hasService: (alias: string) => alias === DEF_AUTH_SRV,
      service: () => auth,
    } as never
    const reply = provideResponse<unknown>()
    const request = {
      alias: 'guarded', params: {}, query: {}, headers: { authorization }, path: '/guarded',
    } as unknown as AbstractRequest
    await client.handler(request, reply)
    return reply.error
  }

  test('a refused session credential clears the session', async () => {
    const updates: unknown[] = []
    const error = await call('ED25519-BASIC-TOKEN envelope', { update: async (token: unknown) => { updates.push(token) } })
    expect(error).toBeInstanceOf(ServerAuthError)
    expect(updates).toEqual([undefined])
  })

  test('a refused request signature keeps the session', async () => {
    const updates: unknown[] = []
    const error = await call(`${BED255_AUTH_SCHEME} Credential=svc Signature=abc`, {
      update: async (token: unknown) => { updates.push(token) },
    })
    expect(error).toBeInstanceOf(ServerAuthError)
    expect(updates).toEqual([])
  })

  test('a server context without a session service gets the typed 401', async () => {
    const error = await call('ED25519-BASIC-TOKEN envelope', { match: async () => true })
    expect(error).toBeInstanceOf(ServerAuthError)
  })
})

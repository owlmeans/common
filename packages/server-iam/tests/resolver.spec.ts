import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import type { Server } from 'bun'
import { AuthForbidden, AuthorizationError } from '@owlmeans/auth'
import { IamError } from '@owlmeans/iam'
import { IAM_API_METADATA, ORGANIZATION_REFUSAL } from '@owlmeans/oidc'
import type { OidcOrganizationClaim } from '@owlmeans/oidc'
import { oidcOrganizationHelper } from '@owlmeans/server-oidc-rp'
import { makeOrganizationResolver } from '@owlmeans/server-iam'
import { ACME, BETA, requestOf, seedSession, start } from './context.js'

/**
 * The organization resolver against a stand-in for the provider's runtime API: the session's own
 * organizations answer from its claims, any other from the entity route — keyed alike.
 */
const GAMMA: OidcOrganizationClaim = { entitySlug: 'gamma', entityKey: 'gamma-key', owner: true, title: 'Gamma' }

const paths: string[] = []
let answer: (path: string) => Response = () => Response.json({ entitySlug: GAMMA.entitySlug, entityKey: GAMMA.entityKey })
let server: Server<undefined>
let base: string

beforeAll(() => {
  server = Bun.serve({
    port: 0,
    hostname: '127.0.0.1',
    fetch: request => {
      const path = new URL(request.url).pathname
      paths.push(path)
      return answer(path)
    },
  })
  base = `http://127.0.0.1:${server.port}/iam/api/runtime`
})

afterAll(() => server.stop(true))

const resolverOf = async (token: string) => {
  const env = await start({ [IAM_API_METADATA]: base })
  await seedSession(env.context, token)

  return { ...env, resolver: makeOrganizationResolver(env.context, requestOf(token)) }
}

describe('@owlmeans/server-iam — makeOrganizationResolver', () => {
  test('an organization of the session answers from its claims, without a call', async () => {
    const { resolver } = await resolverOf('resolver-own')
    const before = paths.length

    expect(await resolver.resolve(BETA.entitySlug)).toEqual({ id: BETA.entityKey, slug: BETA.entitySlug, iamKey: BETA.entityKey })
    expect(await resolver.resolve(ACME.entitySlug)).toEqual(oidcOrganizationHelper.resolvedEntityOf(ACME))
    expect(paths.length).toBe(before)
  })

  test('another organization is asked of the entity route and keyed by its frozen key', async () => {
    const { resolver } = await resolverOf('resolver-other')
    answer = () => Response.json({ entitySlug: GAMMA.entitySlug, entityKey: GAMMA.entityKey, title: GAMMA.title })
    const before = paths.length

    expect(await resolver.resolve('gamma')).toEqual({ id: 'gamma-key', slug: 'gamma', iamKey: 'gamma-key' })
    expect(paths.slice(before)).toEqual(['/iam/api/runtime/organizations/gamma/entity'])
  })

  test('the key equals what the organization\'s own member\'s request entity carries', async () => {
    const admin = await resolverOf('resolver-admin')
    answer = () => Response.json({ entitySlug: GAMMA.entitySlug, entityKey: GAMMA.entityKey })
    const fetched = await admin.resolver.resolve('gamma')

    // A member of Gamma acting in it: the guard puts the session record's `entity` on every request.
    const member = await start({ [IAM_API_METADATA]: base })
    const entity = oidcOrganizationHelper.resolvedEntityOf(GAMMA)
    await seedSession(member.context, 'resolver-member', { acting: GAMMA.entityKey, entity, organizations: [GAMMA] })

    expect(fetched).toEqual(entity)
    expect(fetched.id).toBe(GAMMA.entityKey)
    expect(await makeOrganizationResolver(member.context, requestOf('resolver-member')).resolve('gamma')).toEqual(fetched)
  })

  test('a retired slug resolves to the current one', async () => {
    const { resolver } = await resolverOf('resolver-retired')
    answer = () => Response.json({ entitySlug: 'gamma', entityKey: GAMMA.entityKey })

    expect(await resolver.resolve('gamma-old')).toEqual({ id: 'gamma-key', slug: 'gamma', iamKey: 'gamma-key' })
  })

  test('an answer is kept for the life of the resolver — one request — and no longer', async () => {
    const { context, resolver } = await resolverOf('resolver-cache')
    answer = () => Response.json({ entitySlug: GAMMA.entitySlug, entityKey: GAMMA.entityKey })
    const before = paths.length

    await resolver.resolve('gamma')
    await resolver.resolve('gamma')
    expect(paths.length).toBe(before + 1)
    await makeOrganizationResolver(context, requestOf('resolver-cache')).resolve('gamma')
    expect(paths.length).toBe(before + 2)
  })

  test('a refusal, an older provider or an answer without a key throws — never the slug', async () => {
    const { resolver } = await resolverOf('resolver-fail')

    answer = () => new Response('incident-1', { status: 403 })
    const refused = resolver.resolve('gamma')
    await expect(refused).rejects.toBeInstanceOf(AuthForbidden)
    await expect(refused).rejects.toThrow(ORGANIZATION_REFUSAL)

    answer = () => new Response('Not Found', { status: 404 })
    const missing = resolver.resolve('gamma')
    await expect(missing).rejects.toBeInstanceOf(IamError)
    await expect(missing).rejects.toThrow('runtime:status:404')

    answer = () => Response.json({ entitySlug: 'gamma' })
    await expect(resolver.resolve('gamma')).rejects.toThrow('runtime:entity:gamma')

    // A failure is not kept: the same resolver asks again.
    answer = () => Response.json({ entitySlug: GAMMA.entitySlug, entityKey: GAMMA.entityKey })
    expect(await resolver.resolve('gamma')).toEqual(oidcOrganizationHelper.resolvedEntityOf(GAMMA))
  })

  test('a request without a session is a 401, before anything is sent', async () => {
    const env = await start({ [IAM_API_METADATA]: base })
    const before = paths.length

    await expect(makeOrganizationResolver(env.context, requestOf()).resolve('gamma')).rejects.toBeInstanceOf(AuthorizationError)
    expect(paths.length).toBe(before)
  })
})

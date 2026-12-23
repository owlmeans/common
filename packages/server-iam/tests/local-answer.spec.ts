import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import type { Server } from 'bun'
import { AuthForbidden, AuthorizationError } from '@owlmeans/auth'
import type { AbstractRequest } from '@owlmeans/entrypoint'
import { IAM_API_METADATA, ORGANIZATION_REFUSAL } from '@owlmeans/oidc'
import { appendIamLocalAnswer, IAM_LOCAL_ANSWER_SERVICE, makeIamRuntimeClient, makeOrganizationResolver } from '@owlmeans/server-iam'
import type { IamLocalAnswers, IamRuntimeOrganizationEntity } from '@owlmeans/server-iam'
import { ACCESS_TOKEN, ACME, BETA, requestOf, seedSession, start } from './context.js'

/**
 * The local-answer seam: a deployment's own answer to `organizations.entity`, asked before the
 * provider's runtime API — the provider here a stand-in that records every path it is asked.
 */
const LOCAL: IamRuntimeOrganizationEntity = { entitySlug: 'local-org', entityKey: 'local-key', title: 'local-org' }

const seen: Array<{ path: string, authorization: string | null }> = []
let server: Server<undefined>
let base: string

beforeAll(() => {
  server = Bun.serve({
    port: 0,
    hostname: '127.0.0.1',
    fetch: request => {
      const url = new URL(request.url)
      seen.push({ path: url.pathname, authorization: request.headers.get('authorization') })
      return url.pathname.endsWith('/entity')
        ? Response.json({ entitySlug: 'gamma', entityKey: 'gamma-key' })
        : Response.json({ items: [] })
    },
  })
  base = `http://127.0.0.1:${server.port}/iam/api/runtime`
})

afterAll(() => server.stop(true))

interface Asked { request: AbstractRequest, entitySlug: string }

/** A context holding the seam: `answer` decides each question, `asked` records them. */
const withSeam = async (answer: (entitySlug: string) => Promise<IamRuntimeOrganizationEntity | undefined>) => {
  const asked: Asked[] = []
  const answers: IamLocalAnswers = {
    organizationEntity: async (request, entitySlug) => {
      asked.push({ request, entitySlug })
      return await answer(entitySlug)
    },
  }
  const env = await start({ [IAM_API_METADATA]: base }, context => { appendIamLocalAnswer(context, answers) })

  return { ...env, asked }
}

const refuse = async (): Promise<never> => { throw new AuthForbidden(ORGANIZATION_REFUSAL) }

describe('@owlmeans/server-iam — the local-answer seam', () => {
  test('is registered under its own alias and absent unless appended', async () => {
    const { context } = await withSeam(async () => undefined)
    expect(context.hasService(IAM_LOCAL_ANSWER_SERVICE)).toBe(true)
    expect((await start({ [IAM_API_METADATA]: base })).context.hasService(IAM_LOCAL_ANSWER_SERVICE)).toBe(false)
  })

  test('answers organizations.entity for a request with no session, and the provider is never asked', async () => {
    const { context, asked } = await withSeam(async () => LOCAL)
    const request = requestOf()
    const before = seen.length

    expect(await makeIamRuntimeClient(context, request).organizations.entity('local-org')).toEqual(LOCAL)
    expect(asked).toEqual([{ request, entitySlug: 'local-org' }])
    expect(seen.length).toBe(before)
  })

  test('undefined is not its request: the provider is asked as the session subject', async () => {
    const { context, asked } = await withSeam(async () => undefined)
    await seedSession(context, 'local-through')
    const before = seen.length

    expect(await makeIamRuntimeClient(context, requestOf('local-through')).organizations.entity('gamma'))
      .toEqual({ entitySlug: 'gamma', entityKey: 'gamma-key' })
    expect(asked.map(entry => entry.entitySlug)).toEqual(['gamma'])
    expect(seen.slice(before)).toEqual([
      { path: '/iam/api/runtime/organizations/gamma/entity', authorization: `Bearer ${ACCESS_TOKEN}` },
    ])
  })

  test('undefined for a request with no session ends where it would without a seam: a 401, nothing sent', async () => {
    const { context } = await withSeam(async () => undefined)
    const before = seen.length

    await expect(makeIamRuntimeClient(context, requestOf()).organizations.entity('gamma')).rejects.toBeInstanceOf(AuthorizationError)
    expect(seen.length).toBe(before)
  })

  test('a refusal it throws surfaces unchanged, and the provider is never asked', async () => {
    const { context } = await withSeam(refuse)
    await seedSession(context, 'local-refused')
    const before = seen.length

    const refused = makeIamRuntimeClient(context, requestOf('local-refused')).organizations.entity('gamma')
    await expect(refused).rejects.toBeInstanceOf(AuthForbidden)
    await expect(refused).rejects.toThrow(ORGANIZATION_REFUSAL)
    expect(seen.length).toBe(before)
  })

  test('only organizations.entity asks it: every other runtime call goes to the provider', async () => {
    const { context, asked } = await withSeam(refuse)
    await seedSession(context, 'local-others')
    const client = makeIamRuntimeClient(context, requestOf('local-others'))
    const before = seen.length

    expect(await client.organizations.list()).toEqual([])
    expect(await client.members.list('acme')).toEqual([])
    expect(asked).toEqual([])
    expect(seen.slice(before).map(entry => entry.path)).toEqual([
      '/iam/api/runtime/organizations', '/iam/api/runtime/organizations/acme/members',
    ])
  })
})

describe('@owlmeans/server-iam — makeOrganizationResolver over the seam', () => {
  test('its answer resolves a request with no session, keyed by its key', async () => {
    const { context } = await withSeam(async () => LOCAL)
    const before = seen.length

    expect(await makeOrganizationResolver(context, requestOf()).resolve('local-org'))
      .toEqual({ id: 'local-key', slug: 'local-org', iamKey: 'local-key' })
    expect(seen.length).toBe(before)
  })

  test('undefined keeps the resolver as it is: own claims without a call, any other from the provider', async () => {
    const { context } = await withSeam(async () => undefined)
    await seedSession(context, 'local-resolver')
    const resolver = makeOrganizationResolver(context, requestOf('local-resolver'))
    const before = seen.length

    expect(await resolver.resolve(BETA.entitySlug)).toEqual({ id: BETA.entityKey, slug: BETA.entitySlug, iamKey: BETA.entityKey })
    expect(await resolver.resolve(ACME.entitySlug)).toEqual({ id: ACME.entityKey, slug: ACME.entitySlug, iamKey: ACME.entityKey })
    expect(seen.length).toBe(before)
    expect(await resolver.resolve('gamma')).toEqual({ id: 'gamma-key', slug: 'gamma', iamKey: 'gamma-key' })
    expect(seen.slice(before).map(entry => entry.path)).toEqual(['/iam/api/runtime/organizations/gamma/entity'])
  })

  test('a refusal it throws surfaces; an answer without a key is never keyed by the slug', async () => {
    const refusing = await withSeam(refuse)
    await expect(makeOrganizationResolver(refusing.context, requestOf()).resolve('gamma')).rejects.toThrow(ORGANIZATION_REFUSAL)

    const keyless = await withSeam(async entitySlug => ({ entitySlug, entityKey: '' }))
    await expect(makeOrganizationResolver(keyless.context, requestOf()).resolve('gamma')).rejects.toThrow('runtime:entity:gamma')
  })
})

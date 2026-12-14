import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { IAM_RUNTIME_ROUTES } from '@owlmeans/iam'
import {
  IAM_API_METADATA, ORGANIZATIONS_CLAIM, ORGANIZATIONS_SCOPE, PERMISSIONS_CLAIM, PERMISSIONS_SCOPE,
} from '@owlmeans/oidc'
import type { IamContractOpen, IamContractTarget } from './types.js'

const payloadOf = (jwt: string): Record<string, unknown> =>
  JSON.parse(Buffer.from(jwt.split('.')[1] ?? '', 'base64url').toString('utf8')) as Record<string, unknown>

/**
 * The OIDC + runtime IAM contract a generated app relies on, parameterised by issuer and client: one
 * suite run against the mock (`contract.spec.ts`) and, unchanged, against the platform's IAM — the
 * guard against the mock drifting from the provider it stands in for.
 */
export const describeIamContract = (label: string, open: IamContractOpen): void => {
  describe(`IAM contract — ${label}`, () => {
    let target: IamContractTarget
    let discovery: Record<string, unknown>

    beforeAll(async () => {
      target = await open()
      discovery = await (await fetch(`${target.issuer}/.well-known/openid-configuration`)).json() as Record<string, unknown>
    })

    afterAll(async () => { await target?.close?.() })

    test('discovery: the issuer, pairwise subjects, the endpoints and the runtime IAM API', () => {
      expect(discovery.issuer).toBe(target.issuer)
      expect(discovery.subject_types_supported).toContain('pairwise')
      expect(discovery.scopes_supported).toEqual(expect.arrayContaining(['openid', PERMISSIONS_SCOPE, ORGANIZATIONS_SCOPE]))
      for (const field of ['authorization_endpoint', 'token_endpoint', 'jwks_uri', 'userinfo_endpoint', 'introspection_endpoint']) {
        expect(discovery[field]).toBeString()
      }
      expect(discovery[IAM_API_METADATA]).toBeString()
    })

    test('claims per scope: permission sets of the client; organizations only under their scope', async () => {
      const plain = payloadOf((await target.signIn(`openid ${PERMISSIONS_SCOPE}`)).id_token)
      expect(plain.iss).toBe(target.issuer)
      expect(plain.aud).toBe(target.client.id)
      expect(plain.sub).toBeString()
      const sets = plain[PERMISSIONS_CLAIM] as Array<{ scope: string, permissions: Record<string, boolean> }>
      expect(sets.length).toBeGreaterThan(0)
      expect(sets.every(set => set.scope === target.client.id && typeof set.permissions === 'object')).toBeTrue()
      expect(plain[ORGANIZATIONS_CLAIM]).toBeUndefined()

      const tenanted = payloadOf((await target.signIn(`openid ${PERMISSIONS_SCOPE} ${ORGANIZATIONS_SCOPE}`)).id_token)
      expect(tenanted.sub).toBe(plain.sub)
      const organizations = tenanted[ORGANIZATIONS_CLAIM] as Array<{ entitySlug: string, owner: boolean }>
      expect(organizations.length).toBeGreaterThan(0)
      expect(organizations.every(org => typeof org.entitySlug === 'string' && typeof org.owner === 'boolean')).toBeTrue()
    })

    test('userinfo and introspection answer the same subject; introspection is the own client\'s', async () => {
      const tokens = await target.signIn(`openid ${PERMISSIONS_SCOPE}`)
      const sub = payloadOf(tokens.id_token).sub

      const userinfo = await fetch(String(discovery.userinfo_endpoint), { headers: { authorization: `Bearer ${tokens.access_token}` } })
      expect(userinfo.status).toBe(200)
      expect((await userinfo.json() as { sub: string }).sub).toBe(sub as string)

      const basic = Buffer.from(`${encodeURIComponent(target.client.id)}:${encodeURIComponent(target.client.secret)}`).toString('base64')
      const introspected = await fetch(String(discovery.introspection_endpoint), {
        method: 'POST',
        headers: { authorization: `Basic ${basic}`, 'content-type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ token: tokens.access_token }).toString(),
      })
      expect(introspected.status).toBe(200)
      expect(await introspected.json()).toEqual(expect.objectContaining({ active: true, client_id: target.client.id, sub }))
    })

    test('runtime IAM: the subject\'s organizations with the provider\'s own access token; a forged one is refused', async () => {
      const tokens = await target.signIn(`openid ${PERMISSIONS_SCOPE} ${ORGANIZATIONS_SCOPE}`)
      const url = `${String(discovery[IAM_API_METADATA]).replace(/\/+$/, '')}${IAM_RUNTIME_ROUTES.organizations}`

      const listed = await fetch(url, { headers: { authorization: `Bearer ${tokens.access_token}` } })
      expect(listed.status).toBe(200)
      const { items } = await listed.json() as { items: Array<{ entitySlug: string, owner: boolean }> }
      expect(Array.isArray(items)).toBeTrue()
      if (target.tenanted) {
        expect(items.length).toBeGreaterThan(0)
      }

      const forged = await fetch(url, { headers: { authorization: 'Bearer not-a-token' } })
      expect(forged.status).toBeGreaterThanOrEqual(400)
      expect(forged.status).toBeLessThan(500)
    })
  })
}

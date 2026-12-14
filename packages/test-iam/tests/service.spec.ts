import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { IamClientError, IamDefaultClass, IamGrantOrigin, IamPermissionError, IamUnsupported } from '@owlmeans/iam'
import type { IamGrant, IamService } from '@owlmeans/iam'
import type { IamMock } from '../src/types.js'
import { OWNER, PORTAL, SHOP, startFixture } from './_tools/fixtures.js'
import { makeHttpAgent } from './_tools/http.js'
import { makeRelyingParty } from './_tools/rp.js'

let mock: IamMock
let iam: IamService

beforeAll(async () => {
  mock = await startFixture()
  iam = mock.iamService()
})

afterAll(async () => { await mock.stop() })

describe('@owlmeans/test-iam — the engine-side IamService', () => {
  test('ensureClient provisions a client the provider then signs in for', async () => {
    const callback = 'http://127.0.0.1:9/fresh/callback'
    const client = await iam.ensureClient(OWNER, 'fresh-app', { redirectUris: [callback] })

    expect(client).toEqual(expect.objectContaining({ clientId: 'fresh-app', provisioned: true }))
    expect(client.secret).toBeString()
    expect((await iam.ensureClient(OWNER, 'fresh-app')).secret).toBe(client.secret)
    expect(await iam.getClient(OWNER, 'fresh-app')).toEqual({ clientId: 'fresh-app', provisioned: true })
    expect(mock.clients.get('fresh-app')?.redirectUris).toEqual([callback])
    expect(await iam.getIssuerUrl(OWNER)).toBe(mock.issuer)
  })

  test('a client of another organization is refused; a claim reserves without provisioning', async () => {
    await expect(iam.ensureClient('someone-else', SHOP)).rejects.toBeInstanceOf(IamClientError)
    expect(await iam.claimClient(OWNER, 'reserved-app', 'engine')).toBeTrue()
    expect(await iam.claimClient('someone-else', 'reserved-app')).toBeFalse()
    expect(await iam.getClient(OWNER, 'reserved-app')).toEqual({ clientId: 'reserved-app', provisioned: false })
  })

  test('ensurePermission merges definitions and answers their names; class rules hold', async () => {
    expect(await iam.ensurePermission(OWNER, SHOP, 'invoice', { permission: 'read', area: 'user' })).toBe('invoice--read')
    expect(await iam.ensurePermission(OWNER, SHOP, 'invoice', { permission: 'read', title: 'Read invoices' })).toBe('invoice--read')
    expect(await iam.ensurePermission(OWNER, SHOP)).toBe('Default Resource')

    const listed = await iam.listPermissions(OWNER, SHOP, { areas: ['user'] })
    expect(listed.find(item => item.name === 'invoice--read')).toEqual(expect.objectContaining({ area: 'user', title: 'Read invoices' }))
    expect(listed.some(item => item.name === 'Default Resource')).toBeFalse()
    await expect(iam.ensurePermission(OWNER, SHOP, 'invoice', { permission: 'pay', defaultClass: IamDefaultClass.Owner }))
      .rejects.toBeInstanceOf(IamPermissionError)
  })

  test('grants made through the service reach the persona\'s next token', async () => {
    const bob = mock.personas.subjectOf('bob', SHOP)
    await iam.grantPermission(OWNER, SHOP, bob, 'invoice--read', { resources: ['inv-1'] })

    expect(await iam.listGrants(OWNER, SHOP, bob)).toEqual(expect.arrayContaining([
      expect.objectContaining({ permission: 'invoice--read', resources: ['inv-1'], origin: IamGrantOrigin.Direct }),
      expect.objectContaining({ permission: 'order--view', origin: IamGrantOrigin.Default }),
    ]))
    const rp = await makeRelyingParty(mock)
    const { claims } = await rp.signIn(makeHttpAgent(), SHOP, { loginHint: 'bob' })
    expect(claims.permissions).toEqual([
      { scope: SHOP, permissions: { 'order--view': true } },
      { scope: SHOP, permissions: { 'invoice--read': true }, resources: ['inv-1'] },
    ])
  })

  test('a revoke for one client leaves a grant for every client in place on the others', async () => {
    const granted = (grants: IamGrant[], permission: string): boolean =>
      grants.some(grant => grant.permission === permission && grant.origin === IamGrantOrigin.Direct)
    mock.personas.add({ id: 'erin', label: 'Erin Everywhere', email: 'erin@example.test', organization: 'acme', permissions: ['report--read'] })
    const erinShop = mock.personas.subjectOf('erin', SHOP)
    const erinPortal = mock.personas.subjectOf('erin', PORTAL)
    expect(granted(await iam.listGrants(OWNER, SHOP, erinShop), 'report--read')).toBeTrue()
    expect(granted(await iam.listGrants(OWNER, PORTAL, erinPortal), 'report--read')).toBeTrue()

    await iam.revokePermission(OWNER, SHOP, erinShop, 'report--read')

    expect(granted(await iam.listGrants(OWNER, SHOP, erinShop), 'report--read')).toBeFalse()
    expect(granted(await iam.listGrants(OWNER, PORTAL, erinPortal), 'report--read')).toBeTrue()
    // A revoke of a client-scoped grant touches that client alone.
    const alice = mock.personas.subjectOf('alice', SHOP)
    await iam.revokePermission(OWNER, SHOP, alice, 'order--edit')
    expect(granted(await iam.listGrants(OWNER, SHOP, alice), 'order--edit')).toBeFalse()
    expect(granted(await iam.listGrants(OWNER, PORTAL, mock.personas.subjectOf('alice', PORTAL)), 'project--admin')).toBeTrue()
  })

  test('subjects and users read the same records; groups are not modelled', async () => {
    const subject = await iam.subjects.resolve(PORTAL, 'alice')
    expect(subject?.profileId).toBe(mock.personas.subjectOf('alice', PORTAL))
    expect(iam.subjects.identify(PORTAL, 'alice')).toBe(subject!.profileId)
    expect(await iam.subjects.resolve(PORTAL, 'carol')).toBeNull()

    const users = await iam.listUsers(OWNER, PORTAL)
    expect(users.find(user => user.email === 'alice@example.test')?.home).toBe('acme')
    expect(() => iam.groups.list(OWNER, PORTAL, 'acme')).toThrow(IamUnsupported)
  })
})

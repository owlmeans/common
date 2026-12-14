import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { AuthForbidden, AuthorizationError } from '@owlmeans/auth'
import { IamGrantMode, IamGrantOrigin, IamOrganizationError, IamPermissionError } from '@owlmeans/iam'
import { ORGANIZATION_OWNER_REFUSAL, ORGANIZATION_REFUSAL } from '@owlmeans/oidc'
import type { IamRuntimeClient } from '@owlmeans/server-iam'
import type { IamMock } from '../src/types.js'
import { PORTAL, SHOP, startFixture } from './_tools/fixtures.js'
import { makeHttpAgent } from './_tools/http.js'
import { makeRelyingParty } from './_tools/rp.js'
import type { RelyingParty } from './_tools/types.js'

const SCOPE = 'openid email permissions organizations'

let mock: IamMock
let rp: RelyingParty

const runtimeAs = async (persona: string, clientId: string = PORTAL): Promise<IamRuntimeClient> => {
  const { tokens } = await rp.signIn(makeHttpAgent(), clientId, { loginHint: persona, scope: SCOPE })

  return await rp.runtimeOf(clientId, String(tokens.access_token))
}

const failureOf = async (work: Promise<unknown>): Promise<Error & { type?: string }> => {
  try {
    await work
  } catch (error) {
    return error as Error & { type?: string }
  }
  throw new Error('expected a failure')
}

beforeAll(async () => {
  mock = await startFixture()
  rp = await makeRelyingParty(mock)
})

afterAll(async () => { await mock.stop() })

describe('@owlmeans/test-iam — the runtime IAM API through makeIamRuntimeClient', () => {
  test('lists the caller\'s organizations, home first', async () => {
    const alice = await runtimeAs('alice')

    expect(await alice.organizations.list()).toEqual([
      { entitySlug: 'acme', owner: true, groups: ['admins'], home: true },
      { entitySlug: 'beta', owner: false, groups: ['viewers'] },
    ])
  })

  test('members read the organization; only grantable definitions are offered', async () => {
    const bob = await runtimeAs('bob')
    const members = await bob.members.list('acme')

    expect(members.map(member => [member.email, member.owner])).toEqual([
      ['alice@example.test', true], ['bob@example.test', false],
    ])
    expect(members.find(member => member.email === 'bob@example.test')?.profileId).toBe(mock.personas.subjectOf('bob', PORTAL))
    expect((await bob.permissions.list('acme')).map(permission => permission.name)).toEqual(['ticket--close', 'ticket--assign'])
  })

  test('an owner grants and revokes; the grant reaches the next token as a bound set', async () => {
    const alice = await runtimeAs('alice')
    const bob = mock.personas.subjectOf('bob', PORTAL)

    const granted = await alice.grants.assign('acme', { profileId: bob, permission: 'ticket--assign' })
    expect(granted).toEqual({ profileId: bob, permission: 'ticket--assign', mode: IamGrantMode.Blanket, origin: IamGrantOrigin.Direct })
    expect(await alice.grants.list('acme', { profileId: bob })).toEqual([granted])

    const signedIn = await rp.signIn(makeHttpAgent(), PORTAL, { loginHint: 'bob', scope: SCOPE })
    expect(signedIn.claims.permissions).toEqual([{ scope: PORTAL, permissions: { 'ticket--assign': true }, entitySlug: 'acme' }])

    await alice.grants.revoke('acme', { profileId: bob, permission: 'ticket--assign' })
    expect(await alice.grants.list('acme', { profileId: bob })).toEqual([])
  })

  test('an owner invites, updates and removes members; an invitee can sign in', async () => {
    const alice = await runtimeAs('alice')
    const dave = await alice.members.add('acme', { email: 'dave@example.test', name: 'Dave Invited' })

    expect(dave).toEqual(expect.objectContaining({ email: 'dave@example.test', name: 'Dave Invited', owner: false, groups: [] }))
    expect(mock.personas.get('dave@example.test')?.label).toBe('Dave Invited')
    const signedIn = await rp.signIn(makeHttpAgent(), PORTAL, { loginHint: 'dave@example.test', scope: SCOPE })
    expect(signedIn.claims.sub).toBe(dave.profileId)

    const updated = await alice.members.update('acme', dave.profileId, { groups: ['support'] })
    expect(updated.groups).toEqual(['support'])
    await alice.members.remove('acme', dave.profileId)
    expect((await alice.members.list('acme')).some(member => member.profileId === dave.profileId)).toBeFalse()
  })

  test('a tenanted subject creates and renames organizations; the admin permission lists them all', async () => {
    const alice = await runtimeAs('alice')
    const created = await alice.organizations.create({ title: 'Gamma Team' })

    expect(created).toEqual({ entitySlug: 'gamma-team', title: 'Gamma Team', owner: true, groups: [] })
    expect(await alice.organizations.update('gamma-team', { title: 'Gamma' }))
      .toEqual({ entitySlug: 'gamma-team', title: 'Gamma', owner: true, groups: [] })
    expect((await alice.organizations.list()).map(org => org.entitySlug)).toContain('gamma-team')
    expect((await alice.organizations.all()).map(org => org.entitySlug)).toEqual(expect.arrayContaining(['acme', 'beta', 'gamma-team']))
  })

  test('refusals reach the caller as the platform answers them', async () => {
    const bob = await runtimeAs('bob')
    const alice = await runtimeAs('alice')

    const notAdmin = await failureOf(bob.organizations.all())
    expect(notAdmin).toBeInstanceOf(AuthForbidden)

    const notOwner = await failureOf(bob.grants.assign('acme', { profileId: mock.personas.subjectOf('alice', PORTAL), permission: 'ticket--assign' }))
    expect(notOwner).toBeInstanceOf(AuthForbidden)
    expect(notOwner.message).toContain(ORGANIZATION_OWNER_REFUSAL)

    const notMember = await failureOf(bob.members.list('beta'))
    expect(notMember).toBeInstanceOf(AuthForbidden)
    expect(notMember.message).toContain(ORGANIZATION_REFUSAL)

    const notGrantable = await failureOf(alice.grants.assign('acme', { profileId: mock.personas.subjectOf('bob', PORTAL), permission: 'project--admin' }))
    expect(notGrantable.type).toBe(IamPermissionError.typeName)

    const untenanted = await failureOf((await runtimeAs('alice', SHOP)).organizations.create({ title: 'Nope' }))
    expect(untenanted.type).toBe(IamOrganizationError.typeName)
  })

  test('only the provider\'s own access tokens are accepted', async () => {
    const forged = await failureOf((await rp.runtimeOf(PORTAL, 'not-a-token')).organizations.list())
    expect(forged).toBeInstanceOf(AuthorizationError)

    const other = await startFixture()
    try {
      const otherRp = await makeRelyingParty(other)
      const { tokens } = await otherRp.signIn(makeHttpAgent(), PORTAL, { loginHint: 'alice', scope: SCOPE })
      const foreign = await failureOf((await rp.runtimeOf(PORTAL, String(tokens.access_token))).organizations.list())
      expect(foreign).toBeInstanceOf(AuthorizationError)
    } finally {
      await other.stop()
    }

    const raw = await fetch(`${mock.runtimeBase}/organizations`)
    expect(raw.status).toBe(401)
  })
})

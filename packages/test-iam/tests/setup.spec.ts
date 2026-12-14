import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { createHash, randomBytes } from 'node:crypto'
import { IAM_MOCK_ADMIN_PERMISSION, IAM_MOCK_CALLBACK_PATH, IAM_MOCK_TENANCY_ENV } from '../src/consts.js'
import { startIamMock } from '../src/mock.js'
import { iamMockSetupHelper } from '../src/setup.js'
import type { IamMock } from '../src/types.js'
import type { IamMockPersonaSource } from '../src/setup/types.js'
import { freePort } from './_tools/fixtures.js'
import { makeHttpAgent } from './_tools/http.js'

/**
 * The host side of a generated app's IAM: personas derived per area kind (the shape the test kit's
 * `personaHelper.derive` answers), a redirect URI per app mount, and the client's tenancy flags.
 */
const ENTITY = 'e2e-org'
const OTHER = 'e2e-other-org'
const WEB = 'http://127.0.0.1:4100'
const CLIENT = 'e2e-target'

/** What the kit derives for a tenanted project split into `main` and `admin`. */
const DERIVED: IamMockPersonaSource[] = [
  { key: 'owner', label: 'Owner', app: 'admin', organization: 'probe', permissions: ['project--admin'], signedIn: true },
  { key: 'user', label: 'User', app: 'main', organization: 'probe', permissions: [], signedIn: true },
  { key: 'admin', label: 'Admin (admin)', app: 'admin', organization: 'probe', permissions: ['project--admin'], signedIn: true },
  { key: 'other-org-member', label: 'Member of another organization', app: 'main', organization: 'probe-other', permissions: [], signedIn: true },
  { key: 'guest', label: 'Guest', app: 'main', organization: 'probe', permissions: [], signedIn: false },
]

let mock: IamMock

const authorizeUrl = (redirectUri: string, persona: string, scope = 'openid organizations permissions'): string => {
  const url = new URL(`${mock.issuer}/auth`)
  url.searchParams.set('client_id', CLIENT)
  url.searchParams.set('response_type', 'code')
  url.searchParams.set('scope', scope)
  url.searchParams.set('redirect_uri', redirectUri)
  url.searchParams.set('login_hint', persona)
  url.searchParams.set('code_challenge', createHash('sha256').update(randomBytes(32).toString('base64url')).digest('base64url'))
  url.searchParams.set('code_challenge_method', 'S256')

  return url.toString()
}

beforeAll(async () => {
  const personas = iamMockSetupHelper.personasOf(DERIVED, { entity: ENTITY, organizations: { probe: ENTITY, 'probe-other': OTHER } })
  mock = await startIamMock({ port: await freePort(), personas })
  await mock.clients.register(CLIENT, {
    entityId: ENTITY,
    redirectUris: iamMockSetupHelper.redirectUrisOf([WEB], ['', 'admin']),
    config: iamMockSetupHelper.clientConfigOf({ users: true }),
  })
})

afterAll(async () => { await mock.stop() })

describe('@owlmeans/test-iam — personas, redirect URIs and tenancy from a project\'s structure', () => {
  test('personas: one per signed-in persona, in the client\'s organization (or the mapped one), owners own it', () => {
    const personas = iamMockSetupHelper.personasOf(DERIVED, { entity: ENTITY, organizations: { probe: ENTITY, 'probe-other': OTHER } })

    expect(personas.map(persona => persona.id)).toEqual(['owner', 'user', 'admin', 'other-org-member'])
    expect(personas[0]).toEqual({
      id: 'owner', label: 'Owner', email: 'owner@personas.test', organization: ENTITY, owner: true,
      permissions: ['project--admin'], app: 'admin',
    })
    expect(personas[1]).toEqual({ id: 'user', label: 'User', email: 'user@personas.test', organization: ENTITY, owner: false, permissions: [], app: 'main' })
    expect(personas[3]?.organization).toBe(OTHER)
    // Without a mapping a source organization is kept; without one at all the client's own is used.
    expect(iamMockSetupHelper.personasOf([{ key: 'a', label: 'A', organization: 'x' }, { key: 'b', label: 'B', email: 'b@b.test' }], {
      entity: ENTITY, owners: ['b'], emailDomain: 'e2e.test',
    })).toEqual([
      { id: 'a', label: 'A', email: 'a@e2e.test', organization: 'x', owner: false, permissions: [] },
      { id: 'b', label: 'B', email: 'b@b.test', organization: ENTITY, owner: true, permissions: [] },
    ])
  })

  test('redirect URIs: the web and its dispatcher, then each app mount and its dispatcher — the platform\'s list', () => {
    expect(IAM_MOCK_CALLBACK_PATH).toBe('/dispatcher')
    expect(iamMockSetupHelper.redirectUrisOf([`${WEB}/`, 'http://localhost:4100'], ['', '/admin/', 'backoffice'])).toEqual([
      WEB, `${WEB}/dispatcher`, `${WEB}/admin`, `${WEB}/admin/dispatcher`, `${WEB}/backoffice`, `${WEB}/backoffice/dispatcher`,
      'http://localhost:4100', 'http://localhost:4100/dispatcher', 'http://localhost:4100/admin', 'http://localhost:4100/admin/dispatcher',
      'http://localhost:4100/backoffice', 'http://localhost:4100/backoffice/dispatcher',
    ])
  })

  test('tenancy: the client config flags and the target\'s IAM_TENANCY, none when no flag is on', () => {
    expect(iamMockSetupHelper.clientConfigOf({ users: true, operators: true })).toEqual({ users: true, operators: true })
    expect(iamMockSetupHelper.clientConfigOf({ operators: true })).toEqual({ operators: true })
    expect(iamMockSetupHelper.clientConfigOf({ users: false })).toBeUndefined()
    expect(iamMockSetupHelper.clientConfigOf(null)).toBeUndefined()
    expect(iamMockSetupHelper.tenancyEnvOf({ users: true, operators: true })).toEqual({ [IAM_MOCK_TENANCY_ENV]: 'users,operators' })
    expect(iamMockSetupHelper.tenancyEnvOf(mock.clients.get(CLIENT)?.config)).toEqual({ IAM_TENANCY: 'users' })
    expect(iamMockSetupHelper.tenancyEnvOf({})).toEqual({})
  })

  test('a mounted app signs in at its own dispatcher; the owner holds the admin marker the runtime checks', async () => {
    const admin = `${WEB}/admin${IAM_MOCK_CALLBACK_PATH}`
    const signedIn = await makeHttpAgent().follow(authorizeUrl(admin, 'owner'), admin)
    expect(signedIn.callback?.searchParams.get('code')).toBeString()

    const other = await makeHttpAgent().follow(authorizeUrl(`${WEB}/elsewhere/dispatcher`, 'owner'), `${WEB}/elsewhere`)
    expect(other.callback).toBeUndefined()

    const owner = mock.iamService().subjects.resolve(CLIENT, 'owner')
    expect((await owner)?.permissions.some(set => set.permissions[IAM_MOCK_ADMIN_PERMISSION] === true)).toBeTrue()
    expect((await owner)?.organizations.map(org => [org.entitySlug, org.owner])).toEqual([[ENTITY, true]])
    expect((await mock.iamService().subjects.resolve(CLIENT, 'other-org-member'))?.organizations.map(org => org.entitySlug)).toEqual([OTHER])
    expect(mock.identities().find(identity => identity.persona === 'admin')?.app).toBe('admin')
  })
})

import { afterAll, describe, expect, test } from 'bun:test'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  ADMIN_PERMISSION, appMapHelper, OPERATOR_PERMISSION, ProjectArea, projectStructureHelper, TestLevel,
} from '@owlmeans/viable-common'
import type { AppMap } from '@owlmeans/viable-common'
import { readTestIdentities, testIdentitiesHelper } from '../src/browser/identities.js'
import { TestKitMisconfigured } from '../src/errors.js'
import { makeTestKit } from '../src/kit.js'
import { personaHelper } from '../src/personas.js'
import { createRelayModel } from '../src/model/relay.js'

/** Personas derived from the app map, areas, tenancy and audiences, and the sign-in identities file. Offline. */

const dir = mkdtempSync(join(tmpdir(), 'viable-test-kit-personas-'))
afterAll(() => { rmSync(dir, { recursive: true, force: true }) })

/** The default split plus a custom, tenanted operator area in the back-office app. */
const splitMap = (): AppMap => {
  const map = appMapHelper.defaultFor(['guest', 'user', 'admin', 'operator'])
  map.areas.push({ key: 'dispatch', kind: ProjectArea.Operator, segment: 'dispatch', marker: appMapHelper.markerOf('dispatch'), tenanted: true })
  map.apps.find(app => app.name === 'backoffice')!.areas.push('dispatch')

  return map
}

describe('viable-test-kit — personas', () => {
  test('the legacy map: the owner, one persona per signed-in area, the guest', () => {
    const personas = personaHelper.derive()

    expect(personas.map(persona => persona.key)).toEqual(['owner', 'user', 'admin', 'operator', 'guest'])
    expect(personas.map(persona => persona.path)).toEqual(['/admin', '/frontoffice', '/admin', '/backoffice', '/'])
    expect(personaHelper.find(personas, 'owner').permissions).toEqual([ADMIN_PERMISSION])
    expect(personaHelper.find(personas, 'user').permissions).toEqual([])
    expect(personaHelper.find(personas, 'operator').permissions).toEqual([OPERATOR_PERMISSION])
    expect(personaHelper.find(personas, 'guest')).toMatchObject({ signedIn: false, kind: ProjectArea.Guest, organization: 'probe' })
    // The non-throwing lookup the browser and API parts share: by key, or the persona itself.
    expect(personaHelper.lookup(personas, 'user')).toBe(personaHelper.find(personas, 'user'))
    expect(personaHelper.lookup(personas, 'nobody')).toBeNull()
    expect(personaHelper.lookup(personas, personas[0]!)).toBe(personas[0]!)
    expect(personas.every(persona => persona.app === 'main' && !persona.tenanted)).toBe(true)
  })

  test('a split map: each area\'s home app, a custom area\'s marker, the other organization\'s member', () => {
    const map = splitMap()
    expect(appMapHelper.validate(map)).toEqual([])
    const personas = personaHelper.derive({ apps: map, tenancy: { operators: true, users: false } })

    expect(personas.map(persona => persona.key)).toEqual(['owner', 'user', 'admin', 'operator', 'dispatch', 'other-org-member', 'guest'])
    expect(personaHelper.find(personas, 'admin')).toMatchObject({ app: 'admin', path: '/admin' })
    expect(personaHelper.find(personas, 'dispatch')).toMatchObject({
      app: 'backoffice', kind: ProjectArea.Operator, permissions: ['project--dispatch'], tenanted: true,
      path: appMapHelper.areaUrlOf(map, 'dispatch'),
    })
    expect(personaHelper.find(personas, 'dispatch').label).toContain('(backoffice)')
    expect(personaHelper.find(personas, 'user').tenanted).toBe(false)
    expect(personaHelper.find(personas, 'other-org-member')).toMatchObject({
      organization: 'probe-other', area: 'operator', permissions: [OPERATOR_PERMISSION], signedIn: true,
    })
    // Each persona carries its organization's key, as the test api derives it.
    expect(personaHelper.find(personas, 'other-org-member').organizationKey).toBe('probekeyca6ad79aa8999c54')
    expect(personas.filter(persona => persona.key !== 'other-org-member').every(persona => persona.organizationKey === 'probekeyba9c736f19e7f60b'))
      .toBe(true)
  })

  test('audiences give one persona each, with the extra permissions of the area and of the audience', () => {
    const personas = personaHelper.derive({
      audiences: { user: ['Customers', 'Store managers'] },
      permissions: { user: ['order--list'], 'user/Store managers': ['store--edit'] },
    })

    expect(personas.map(persona => persona.key)).toEqual(['owner', 'user-customers', 'user-store-managers', 'admin', 'operator', 'guest'])
    expect(personaHelper.find(personas, 'user-customers')).toMatchObject({ audience: 'Customers', permissions: ['order--list'] })
    expect(personaHelper.find(personas, 'user-store-managers').permissions).toEqual(['order--list', 'store--edit'])
  })

  test('a structure: its pairs only — the static site part gets no persona', () => {
    const structure = projectStructureHelper.withSite(projectStructureHelper.defaultFor(['guest', 'user', 'admin']), true)
    expect(projectStructureHelper.siteOf(structure)).not.toBeNull()
    const personas = personaHelper.derive({ structure })

    expect(new Set(personas.map(persona => persona.app))).toEqual(new Set(['main', 'admin']))
    expect(personas.map(persona => persona.key)).toEqual(['owner', 'user', 'admin', 'guest'])
    expect(personaHelper.find(personas, 'guest').path).toBe(appMapHelper.areaUrlOf(projectStructureHelper.appMapOf(structure), 'guest'))
  })

  test('a persona source read from JSON', () => {
    const source = personaHelper.parse(JSON.stringify({
      apps: splitMap(), tenancy: { users: true }, audiences: { user: ['Buyers'] },
    }))

    expect(source.tenancy).toEqual({ operators: false, users: true })
    expect(personaHelper.derive(source).map(persona => persona.key)).toContain('user-buyers')
    expect(() => personaHelper.parse('[]')).toThrow(TestKitMisconfigured)
    expect(() => personaHelper.parse('{"audiences":{"user":"Buyers"}}')).toThrow(/list of strings/)
    expect(() => personaHelper.find([], 'nobody')).toThrow(TestKitMisconfigured)
  })
})

describe('viable-test-kit — sign-in identities', () => {
  test('reads a list or { identities }, tolerating key and login_hint, skipping what is no identity', () => {
    const path = join(dir, 'identities.json')
    writeFileSync(path, JSON.stringify({
      identities: [
        { key: 'owner', label: 'Owner', login_hint: 'owner', issuer: 'http://127.0.0.1:4100' },
        { persona: 'user', cookie: { name: 'test-iam-persona', value: 'user', url: 'http://127.0.0.1:4100' } },
        { nope: true },
      ],
    }))

    expect(readTestIdentities(path)).toEqual([
      { persona: 'owner', label: 'Owner', issuer: 'http://127.0.0.1:4100', loginHint: 'owner' },
      { persona: 'user', cookie: { name: 'test-iam-persona', value: 'user', url: 'http://127.0.0.1:4100' } },
    ])
    writeFileSync(join(dir, 'list.json'), JSON.stringify([{ persona: 'admin' }]))
    expect(readTestIdentities(join(dir, 'list.json'))).toEqual([{ persona: 'admin' }])
    writeFileSync(join(dir, 'bad.json'), '{')
    expect(() => readTestIdentities(join(dir, 'bad.json'))).toThrow(TestKitMisconfigured)

    // An IAM mock's older file: no singular cookie, the browser library's list — the issuer host's entry is taken.
    const cookie = (domain: string) => ({ name: 'test-iam-persona', value: 'bob', domain, path: '/', expires: -1, httpOnly: false, secure: false, sameSite: 'Lax' })
    writeFileSync(join(dir, 'older.json'), JSON.stringify([
      { persona: 'bob', issuer: 'http://localhost:4200/oidc', loginHint: 'bob', cookies: [cookie('127.0.0.1'), cookie('localhost')] },
      { persona: 'eve', cookies: [cookie('127.0.0.1')] },
    ]))
    expect(testIdentitiesHelper.read(join(dir, 'older.json'))).toEqual([
      { persona: 'bob', issuer: 'http://localhost:4200/oidc', loginHint: 'bob', cookie: { name: 'test-iam-persona', value: 'bob', domain: 'localhost', path: '/' } },
      { persona: 'eve', cookie: { name: 'test-iam-persona', value: 'bob', domain: '127.0.0.1', path: '/' } },
    ])
  })

  test('the kit reads the identities file its environment names', () => {
    const path = join(dir, 'kit-identities.json')
    writeFileSync(path, JSON.stringify([{ persona: 'owner', loginHint: 'owner' }]))
    const kit = makeTestKit({
      level: TestLevel.E2e,
      env: { level: TestLevel.E2e, apps: [], identities: path, chromiumArgs: [], missing: [] },
      model: createRelayModel('', 'not used'),
    })

    expect(kit.browser.identities()).toEqual([{ persona: 'owner', loginHint: 'owner' }])
    expect(kit.persona('owner').permissions).toEqual([ADMIN_PERMISSION])
    expect(kit.usePersonas({ tenancy: { operators: false, users: true } }).map(persona => persona.key)).toContain('other-org-member')
  })
})

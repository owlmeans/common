import { describe, expect, test } from 'bun:test'
import { IAM_MOCK_ADMIN_PERMISSION, IAM_MOCK_STATE_VERSION } from '../src/consts.js'
import { IamMockError } from '../src/errors.js'
import { startIamMock } from '../src/mock.js'
import type { IamMockState } from '../src/types.js'
import { CALLBACK, CLIENTS, freePort, PERSONAS, PORTAL, SHOP, startFixture } from './_tools/fixtures.js'
import { makeHttpAgent } from './_tools/http.js'
import { makeRelyingParty } from './_tools/rp.js'

const SCOPE = 'openid email permissions organizations offline_access'

describe('@owlmeans/test-iam — state across host instances', () => {
  test('an instance restored from the saved state honours the tokens, sessions and records of the first', async () => {
    const port = await freePort()
    const first = await startFixture({ port })
    const agent = makeHttpAgent()
    let state: IamMockState
    let signedIn
    try {
      const rp = await makeRelyingParty(first)
      signedIn = await rp.signIn(agent, PORTAL, { loginHint: 'alice', scope: SCOPE, prompt: 'consent' })
      expect(signedIn.tokens.refresh_token).toBeString()
      await (await rp.runtimeOf(PORTAL, String(signedIn.tokens.access_token))).members.add('acme', { email: 'erin@example.test' })
      // Through JSON, as a host hands it to the next process.
      state = JSON.parse(JSON.stringify(first.save())) as IamMockState
    } finally {
      await first.stop()
    }
    expect(state.version).toBe(IAM_MOCK_STATE_VERSION)
    expect(state.issuer).toBe(first.issuer)

    const second = await startFixture({ port, state })
    try {
      const rp = await makeRelyingParty(second)
      const portal = await rp.client(PORTAL)

      const introspected = await portal.introspect(signedIn.tokens)
      expect(introspected.active).toBeTrue()
      expect(introspected.sub).toBe(second.personas.subjectOf('alice', PORTAL))

      const claims = await portal.userinfo(signedIn.tokens, String(signedIn.claims.sub))
      expect(claims.email).toBe('alice@example.test')
      expect(claims.organizations).toEqual(signedIn.claims.organizations)

      const runtime = await rp.runtimeOf(PORTAL, String(signedIn.tokens.access_token))
      expect((await runtime.members.list('acme')).map(member => member.email)).toContain('erin@example.test')

      const refreshed = await portal.refresh(signedIn.tokens)
      expect(refreshed.access_token).toBeString()
      expect(refreshed.access_token).not.toBe(signedIn.tokens.access_token)
      expect((await portal.introspect(refreshed)).active).toBeTrue()

      // The browser's session from the first instance: no picker, no hint needed.
      const again = await agent.follow((await rp.authorizationOf(SHOP)).url, CALLBACK(SHOP))
      expect(again.callback?.searchParams.get('code')).toBeString()

      expect(second.events().some(event => event.kind === 'sign-in' && event.persona === 'alice' && event.detail === 'login_hint')).toBeTrue()
      expect(second.personas.get('erin@example.test')).not.toBeNull()
    } finally {
      await second.stop()
    }
  })

  test('the admin permission survives a restore that does not name it again; absent everywhere it is the platform marker', async () => {
    const port = await freePort()
    // The first instance names another permission; the restore names none and must keep it.
    const first = await startIamMock({ port, personas: PERSONAS, clients: CLIENTS(), adminPermission: 'org--lister' })
    let state: IamMockState
    try {
      first.personas.add({ ...PERSONAS[0], permissions: ['org--lister'] })
      state = JSON.parse(JSON.stringify(first.save())) as IamMockState
    } finally {
      await first.stop()
    }
    expect(state.adminPermission).toBe('org--lister')

    const restored = await startIamMock({ port, state })
    try {
      const rp = await makeRelyingParty(restored)
      const { tokens } = await rp.signIn(makeHttpAgent(), PORTAL, { loginHint: 'alice', scope: SCOPE })
      const runtime = await rp.runtimeOf(PORTAL, String(tokens.access_token))
      expect((await runtime.organizations.all()).map(org => org.entitySlug)).toEqual(expect.arrayContaining(['acme', 'beta']))
    } finally {
      await restored.stop()
    }

    // No option and no state: the platform's admin marker lists them all (alice holds `project--admin`).
    const fresh = await startIamMock({ port: await freePort(), personas: PERSONAS, clients: CLIENTS() })
    try {
      expect(fresh.save().adminPermission).toBe(IAM_MOCK_ADMIN_PERMISSION)
      const rp = await makeRelyingParty(fresh)
      const { tokens } = await rp.signIn(makeHttpAgent(), PORTAL, { loginHint: 'alice', scope: SCOPE })
      const runtime = await rp.runtimeOf(PORTAL, String(tokens.access_token))
      expect((await runtime.organizations.all()).map(org => org.entitySlug)).toEqual(expect.arrayContaining(['acme', 'beta']))
    } finally {
      await fresh.stop()
    }
  })

  test('a state is refused on another port or of another version', async () => {
    const port = await freePort()
    const mock = await startFixture({ port })
    const state = mock.save()
    await mock.stop()

    const elsewhere = await freePort()
    await expect(startIamMock({ port: elsewhere, state })).rejects.toBeInstanceOf(IamMockError)
    await expect(startIamMock({ port, state: { ...state, version: IAM_MOCK_STATE_VERSION + 1 } })).rejects.toBeInstanceOf(IamMockError)
  })
})

describe('@owlmeans/test-iam — organizations held from the start', () => {
  test('an organization given with a frozen key carries it, and a restored state keeps the key it saved', async () => {
    const port = await freePort()
    const first = await startIamMock({ port, organizations: [{ id: 'acme', entityKey: 'probekey0123456789abcdef' }], personas: PERSONAS })
    let state: IamMockState
    try {
      const saved = first.save()
      expect(saved.directory.organizations.find(org => org.id === 'acme')?.entityKey).toBe('probekey0123456789abcdef')
      // Not given a key: derived, as before.
      expect(saved.directory.organizations.find(org => org.id === 'beta')?.entityKey).toStartWith('key-')
      state = JSON.parse(JSON.stringify(saved)) as IamMockState
    } finally {
      await first.stop()
    }
    const second = await startIamMock({ port, state, organizations: [{ id: 'acme', entityKey: 'probekeyffffffffffffffff' }] })
    try {
      expect(second.save().directory.organizations.find(org => org.id === 'acme')?.entityKey).toBe('probekey0123456789abcdef')
    } finally {
      await second.stop()
    }
  })
})

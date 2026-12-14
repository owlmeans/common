import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { identityKeyHelper } from '@owlmeans/server-auth-identity'
import { IAM_API_METADATA } from '@owlmeans/oidc'
import { IAM_MOCK_PERSONA_COOKIE } from '../src/consts.js'
import type { IamMock } from '../src/types.js'
import { CALLBACK, LOGGED_OUT, PORTAL, SHOP, startFixture } from './_tools/fixtures.js'
import { makeHttpAgent } from './_tools/http.js'
import { makeRelyingParty } from './_tools/rp.js'
import type { RelyingParty } from './_tools/types.js'

let mock: IamMock
let rp: RelyingParty

beforeAll(async () => {
  mock = await startFixture()
  rp = await makeRelyingParty(mock)
})

afterAll(async () => { await mock.stop() })

describe('@owlmeans/test-iam — the code flow over HTTP', () => {
  test('discovery advertises the endpoints, pairwise subjects and the runtime IAM API', async () => {
    const response = await fetch(`${mock.issuer}/.well-known/openid-configuration`)
    const discovery = await response.json() as Record<string, unknown>

    expect(response.status).toBe(200)
    expect(discovery.issuer).toBe(mock.issuer)
    expect(discovery[IAM_API_METADATA]).toBe(mock.runtimeBase)
    expect(discovery.subject_types_supported).toEqual(['pairwise'])
    for (const field of ['authorization_endpoint', 'token_endpoint', 'jwks_uri', 'userinfo_endpoint', 'introspection_endpoint', 'end_session_endpoint']) {
      expect(String(discovery[field])).toStartWith(mock.issuer)
    }
    expect(discovery.scopes_supported).toEqual(expect.arrayContaining(['openid', 'email', 'permissions', 'organizations']))
    const jwks = await (await fetch(String(discovery.jwks_uri))).json() as { keys: { kty: string, d?: string }[] }
    expect(jwks.keys[0].kty).toBe('RSA')
    expect(jwks.keys[0].d).toBeUndefined()
  })

  test('a login_hint signs the persona in without a page; the tokens carry its pairwise subject', async () => {
    const { tokens, claims } = await rp.signIn(makeHttpAgent(), SHOP, { loginHint: 'alice' })

    expect(tokens.access_token).toBeString()
    expect(claims.iss).toBe(mock.issuer)
    expect(claims.aud).toBe(SHOP)
    expect(claims.sub).toBe(mock.personas.subjectOf('alice', SHOP))
    expect(mock.events().some(event => event.kind === 'sign-in' && event.persona === 'alice' && event.detail === 'login_hint')).toBeTrue()
    expect(mock.events().some(event => event.kind === 'token' && event.clientId === SHOP)).toBeTrue()
  })

  test('a login_hint may name the persona by e-mail', async () => {
    const { claims } = await rp.signIn(makeHttpAgent(), SHOP, { loginHint: 'bob@example.test' })

    expect(claims.sub).toBe(mock.personas.subjectOf('bob', SHOP))
  })

  test('the persona cookie signs the persona in without a page', async () => {
    const agent = makeHttpAgent()
    agent.setCookie(IAM_MOCK_PERSONA_COOKIE, 'bob')
    const { claims } = await rp.signIn(agent, SHOP)

    expect(claims.sub).toBe(mock.personas.subjectOf('bob', SHOP))
    expect(mock.events().some(event => event.kind === 'sign-in' && event.persona === 'bob' && event.detail === 'cookie')).toBeTrue()
  })

  test('with neither, the picker lists every enabled persona; choosing one completes the flow', async () => {
    const agent = makeHttpAgent()
    const { url, verifier } = await rp.authorizationOf(SHOP)
    const shown = await agent.follow(url, CALLBACK(SHOP))

    expect(shown.response?.status).toBe(200)
    expect(shown.body).toContain('>Alice Owner</button>')
    expect(shown.body).toContain('>Bob Member</button>')
    expect(shown.body).not.toContain('Carol Disabled')

    const chosen = await agent.follow(`${shown.url}?persona=alice`, CALLBACK(SHOP))
    const { claims } = await rp.exchange(SHOP, chosen.callback!, verifier)
    expect(claims.sub).toBe(mock.personas.subjectOf('alice', SHOP))
  })

  test('an unknown persona shows the picker with a notice; cancel and a disabled persona end in access_denied', async () => {
    const unknown = await makeHttpAgent().follow((await rp.authorizationOf(SHOP, { loginHint: 'nobody' })).url, CALLBACK(SHOP))
    expect(unknown.response?.status).toBe(200)
    expect(unknown.body).toContain('role="alert"')

    const agent = makeHttpAgent()
    const shown = await agent.follow((await rp.authorizationOf(SHOP)).url, CALLBACK(SHOP))
    const cancelled = await agent.follow(`${shown.url}?cancel=1`, CALLBACK(SHOP))
    expect(cancelled.callback?.searchParams.get('error')).toBe('access_denied')

    const disabled = await makeHttpAgent().follow((await rp.authorizationOf(SHOP, { loginHint: 'carol' })).url, CALLBACK(SHOP))
    expect(disabled.callback?.searchParams.get('error')).toBe('access_denied')
  })

  test('a session is reused for the next client; a hint naming another persona replaces it', async () => {
    const agent = makeHttpAgent()
    const first = await rp.signIn(agent, SHOP, { loginHint: 'alice' })
    const again = await rp.signIn(agent, PORTAL)
    const switched = await rp.signIn(agent, SHOP, { loginHint: 'bob' })

    expect(first.claims.sub).toBe(mock.personas.subjectOf('alice', SHOP))
    expect(again.claims.sub).toBe(mock.personas.subjectOf('alice', PORTAL))
    expect(switched.claims.sub).toBe(mock.personas.subjectOf('bob', SHOP))
  })

  test('introspection answers its own client only', async () => {
    const { tokens } = await rp.signIn(makeHttpAgent(), SHOP, { loginHint: 'alice' })

    const own = await (await rp.client(SHOP)).introspect(tokens)
    expect(own.active).toBeTrue()
    expect(own.client_id).toBe(SHOP)
    expect(own.sub).toBe(mock.personas.subjectOf('alice', SHOP))

    const foreign = await (await rp.client(PORTAL)).introspect(tokens)
    expect(foreign.active).toBeFalse()
  })

  test('userinfo claims follow the granted scopes', async () => {
    const bare = await rp.signIn(makeHttpAgent(), SHOP, { loginHint: 'alice', scope: 'openid' })
    const sub = mock.personas.subjectOf('alice', SHOP)
    const minimal = await (await rp.client(SHOP)).userinfo(bare.tokens, sub)
    expect(minimal.sub).toBe(sub)
    expect(minimal.username).toBeUndefined()
    expect(minimal.email).toBeUndefined()
    expect(minimal.permissions).toBeUndefined()
    expect(minimal.organizations).toBeUndefined()

    const full = await rp.signIn(makeHttpAgent(), SHOP, { loginHint: 'alice', scope: 'openid profile email permissions' })
    const claims = await (await rp.client(SHOP)).userinfo(full.tokens, sub)
    expect(claims.email).toBe('alice@example.test')
    expect(claims.email_verified).toBeTrue()
    expect(claims.preferred_username).toBe(sub.slice(sub.lastIndexOf(':') + 1).substring(0, 20))
    expect(claims.permissions).toEqual([
      { scope: SHOP, permissions: { 'project--admin': true, 'order--edit': true, 'order--view': true } },
    ])
    expect(claims.organizations).toBeUndefined()
  })

  test('a tenanted client gets organizations and bound sets only under the organizations scope', async () => {
    const sub = mock.personas.subjectOf('alice', PORTAL)
    const flat = await rp.signIn(makeHttpAgent(), PORTAL, { loginHint: 'alice', scope: 'openid permissions' })
    expect(flat.claims.organizations).toBeUndefined()
    expect(flat.claims.permissions).toEqual([
      { scope: PORTAL, permissions: { 'project--admin': true } },
      { scope: PORTAL, permissions: { 'ticket--close': true } },
    ])

    const tenanted = await rp.signIn(makeHttpAgent(), PORTAL, { loginHint: 'alice', scope: 'openid permissions organizations' })
    const claims = await (await rp.client(PORTAL)).userinfo(tenanted.tokens, sub)
    expect(claims.organizations).toEqual([
      expect.objectContaining({ entitySlug: 'acme', owner: true, groups: ['admins'], home: true }),
      expect.objectContaining({ entitySlug: 'beta', owner: false, groups: ['viewers'] }),
    ])
    expect((claims.organizations as { entityKey: string }[])[0].entityKey).toBeString()
    expect(claims.permissions).toEqual([
      { scope: PORTAL, permissions: { 'project--admin': true } },
      { scope: PORTAL, permissions: { 'ticket--close': true }, entitySlug: 'acme' },
    ])
    expect(tenanted.claims.organizations).toEqual(claims.organizations)
  })

  test('a single-tenant client sees its owning organization; a persona without grants gets a padded set', async () => {
    const { claims } = await rp.signIn(makeHttpAgent(), SHOP, { loginHint: 'bob', scope: 'openid permissions organizations' })

    expect(claims.organizations).toEqual([expect.objectContaining({ entitySlug: 'owner-entity', owner: false, home: true })])
    expect(claims.permissions).toEqual([{ scope: SHOP, permissions: { 'order--view': true } }])

    const portal = await rp.signIn(makeHttpAgent(), PORTAL, { loginHint: 'bob', scope: 'openid permissions' })
    expect(portal.claims.permissions).toEqual([{ scope: PORTAL, permissions: {} }])
  })

  test('the pairwise subject is stable per client, differs across clients and is the identity store\'s', async () => {
    const one = await rp.signIn(makeHttpAgent(), SHOP, { loginHint: 'alice' })
    const two = await rp.signIn(makeHttpAgent(), SHOP, { loginHint: 'alice' })
    const other = await rp.signIn(makeHttpAgent(), PORTAL, { loginHint: 'alice' })

    expect(one.claims.sub).toBe(two.claims.sub)
    expect(other.claims.sub).not.toBe(one.claims.sub)
    expect(one.claims.sub).toBe(identityKeyHelper.profileIdOf(SHOP, 'alice'))
    expect(other.claims.sub).toBe(identityKeyHelper.profileIdOf(PORTAL, 'alice'))
  })

  test('end-session confirms, signs the browser out and returns to the client', async () => {
    const agent = makeHttpAgent()
    const { tokens } = await rp.signIn(agent, SHOP, { loginHint: 'alice' })
    const end = new URL(`${mock.issuer}/session/end`)
    end.searchParams.set('id_token_hint', String(tokens.id_token))
    end.searchParams.set('post_logout_redirect_uri', LOGGED_OUT(SHOP))

    const page = await agent.get(end.toString())
    const html = await page.text()
    expect(page.status).toBe(200)
    expect(html).toContain('name="logout">Sign out</button>')
    const action = /action="([^"]+)"/.exec(html)![1]
    const xsrf = /name="xsrf" value="([^"]+)"/.exec(html)![1]

    const confirmed = await agent.post(new URL(action, mock.issuer).toString(), { xsrf, logout: 'yes' })
    expect([302, 303]).toContain(confirmed.status)
    expect(confirmed.headers.get('location')).toStartWith(LOGGED_OUT(SHOP))
    expect(mock.events().some(event => event.kind === 'end-session')).toBeTrue()

    const next = await agent.follow((await rp.authorizationOf(SHOP)).url, CALLBACK(SHOP))
    expect(next.body).toContain('Choose a persona')
  })
})

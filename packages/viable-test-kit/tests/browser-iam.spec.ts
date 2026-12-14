import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { createHash } from 'node:crypto'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import type { IncomingMessage, Server, ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { configureLog, logConfig } from '@owlmeans/log'
import { iamMockSetupHelper, startIamMock } from '@owlmeans/test-iam'
import type { IamMock } from '@owlmeans/test-iam'
import { TestLevel } from '@owlmeans/viable-common'
import type { TestBrowserSession, TestIdentity } from '../src/browser/types.js'
import { makeTestKit } from '../src/kit.js'
import type { TestKit } from '../src/kit/types.js'
import { createRelayModel } from '../src/model/relay.js'
import { personaHelper } from '../src/personas.js'

/**
 * The kit against the real IAM mock (`@owlmeans/test-iam`): the identities file the mock writes,
 * read as it is; the personas the kit derives, placed in the mock by its setup helper; a loopback
 * web doing the code flow. Two personas in ONE browser context: the second must not ride the
 * first's provider session. Offline — the locally installed Chromium.
 */

const CLIENT = 'kit-web'
const ENTITY = 'kit-org'
const VERIFIER = 'kit-browser-iam-verifier-0123456789-abcdefghijklmnop'
const CHALLENGE = createHash('sha256').update(VERIFIER).digest('base64url')

const dir = mkdtempSync(join(tmpdir(), 'viable-test-kit-iam-'))
let web: Server
let webOrigin = ''
let mock: IamMock
let secret = ''
let tokenEndpoint = ''
let level: ReturnType<typeof logConfig>['level']

const page = (body: string): string => `<!doctype html><html data-consent="idle"><head><title>harness</title></head><body>${body}</body></html>`
const send = (res: ServerResponse, html: string, headers: Record<string, string> = {}): void => {
  res.writeHead(200, { 'content-type': 'text/html', ...headers }).end(html)
}
const cookieOf = (req: IncomingMessage, name: string): string | undefined =>
  (req.headers.cookie ?? '').split(';').map(part => part.trim().split('=')).find(([key]) => key === name)?.[1]

/** The web's own session: who the provider's id_token named, by e-mail. */
const webRoute = (req: IncomingMessage, res: ServerResponse): void => {
  void (async () => {
    const url = new URL(req.url ?? '/', webOrigin)
    const who = cookieOf(req, 'who')
    if (['/admin', '/frontoffice', '/backoffice'].includes(url.pathname)) {
      send(res, who != null
        ? page(`<main id="area">${decodeURIComponent(who)}</main>`)
        : page('<div data-require-auth="checking"><div role="status" data-panel-loading>Loading</div></div><script>setTimeout(() => location.replace("/dispatcher?to=" + encodeURIComponent(location.pathname)), 200)</script>'))

      return
    }
    if (url.pathname === '/dispatcher') {
      const code = url.searchParams.get('code')
      if (code != null) {
        const exchanged = await fetch(tokenEndpoint, {
          method: 'POST',
          headers: {
            authorization: `Basic ${Buffer.from(`${CLIENT}:${secret}`).toString('base64')}`,
            'content-type': 'application/x-www-form-urlencoded',
          },
          body: new URLSearchParams({
            grant_type: 'authorization_code', code, redirect_uri: `${webOrigin}/dispatcher`, code_verifier: VERIFIER,
          }).toString(),
        })
        const tokens = await exchanged.json() as { id_token: string }
        const claims = JSON.parse(Buffer.from(tokens.id_token.split('.')[1]!, 'base64url').toString('utf8')) as { email: string }
        send(res, page(`<script>location.replace(${JSON.stringify(decodeURIComponent(cookieOf(req, 'to') ?? '/admin'))})</script>`),
          { 'set-cookie': `who=${encodeURIComponent(claims.email)}; Path=/` })

        return
      }
      const authorize = new URL(`${mock.issuer}/auth`)
      authorize.search = new URLSearchParams({
        client_id: CLIENT, response_type: 'code', scope: 'openid email', redirect_uri: `${webOrigin}/dispatcher`,
        code_challenge: CHALLENGE, code_challenge_method: 'S256',
      }).toString()
      send(res, page(`<label><input type="checkbox" data-login-terms> Terms</label>
        <button data-login-method="oidc" onclick="location.href=${JSON.stringify(authorize.href).replace(/"/g, '&quot;')}">Sign in</button>`),
      { 'set-cookie': `to=${encodeURIComponent(url.searchParams.get('to') ?? '/admin')}; Path=/` })

      return
    }
    if (url.pathname === '/logout') {
      send(res, page('<h1>Signed out</h1>'), { 'set-cookie': 'who=; Path=/; Max-Age=0' })

      return
    }
    send(res, page('<h1>Home</h1>'))
  })().catch(error => { res.writeHead(500).end(String(error)) })
}

/** A kit over an identities file, the default personas (owner, user, admin, operator, guest). */
const kitOf = (identities: unknown[], name: string): TestKit => {
  const file = join(dir, `${name}.json`)
  writeFileSync(file, JSON.stringify(identities))

  return makeTestKit({
    level: TestLevel.E2e,
    env: {
      level: TestLevel.E2e,
      apps: [{ name: 'main', webUrl: webOrigin, apiUrl: `${webOrigin}/api` }],
      identities: file,
      artifacts: join(dir, `${name}-artifacts`),
      chromiumArgs: ['--disable-dev-shm-usage', '--disable-gpu'],
      missing: [],
    },
    model: createRelayModel('', 'not used'),
  })
}

const signInEvents = (): Array<{ persona?: string, detail?: string }> => mock.events().filter(event => event.kind === 'sign-in')

/** Persona A, the web signed out (the provider's session for A kept), then persona B — in one context. */
const aThenB = async (kit: TestKit): Promise<{ first: string | null, second: string | null }> => {
  const session: TestBrowserSession = await kit.browser.open()
  try {
    await kit.signIn(session, 'owner')
    const first = await session.page.locator('#area').textContent()
    await session.goto('/logout')
    await kit.signIn(session, 'user')

    return { first, second: await session.page.locator('#area').textContent() }
  } finally {
    await session.close()
  }
}

beforeAll(async () => {
  level = logConfig().level
  configureLog({ level: 'silent' })
  web = createServer(webRoute)
  await new Promise<void>(resolve => { web.listen(0, '127.0.0.1', resolve) })
  webOrigin = `http://127.0.0.1:${(web.address() as AddressInfo).port}`

  const probe = createServer()
  await new Promise<void>(resolve => { probe.listen(0, '127.0.0.1', resolve) })
  const port = (probe.address() as AddressInfo).port
  await new Promise<void>(resolve => { probe.close(() => { resolve() }) })

  mock = await startIamMock({
    port, personas: iamMockSetupHelper.personasOf(personaHelper.derive(), { entity: ENTITY, organizations: { probe: ENTITY } }),
  })
  secret = (await mock.clients.register(CLIENT, { entityId: ENTITY, redirectUris: iamMockSetupHelper.redirectUrisOf([webOrigin]) })).secret
  tokenEndpoint = String((await (await fetch(`${mock.issuer}/.well-known/openid-configuration`)).json() as { token_endpoint: string }).token_endpoint)
})

afterAll(async () => {
  await mock.stop()
  await new Promise<void>(resolve => { web.close(() => { resolve() }) })
  rmSync(dir, { recursive: true, force: true })
  configureLog({ level })
})

describe('viable-test-kit — sign-in against the IAM mock', () => {
  test('the mock\'s identities file is the kit\'s as it is: issuer, login_hint and the persona cookie', async () => {
    const written: TestIdentity[] = mock.identities([webOrigin])
    const kit = kitOf(written, 'shape')
    try {
      const owner = kit.browser.identities().find(identity => identity.persona === 'owner')
      expect(owner).toEqual(expect.objectContaining({ persona: 'owner', label: 'Owner', issuer: mock.issuer, loginHint: 'owner' }))
      expect(owner?.cookie).toEqual(expect.objectContaining({ name: 'test-iam-persona', value: 'owner', url: mock.origin }))
      expect(kit.browser.identities().map(identity => identity.persona).sort()).toEqual(['admin', 'operator', 'owner', 'user'])
    } finally {
      await kit.close()
    }
  })

  test('approves by login_hint: the owner, then the user in the same context', async () => {
    const kit = kitOf(mock.identities([webOrigin]), 'hint')
    const before = signInEvents().length
    try {
      expect(await aThenB(kit)).toEqual({ first: 'owner@personas.test', second: 'user@personas.test' })
      expect(signInEvents().slice(before)).toEqual([
        expect.objectContaining({ persona: 'owner', detail: 'login_hint' }),
        expect.objectContaining({ persona: 'user', detail: 'login_hint' }),
      ])
    } finally {
      await kit.close()
    }
  }, 60_000)

  test('approves by the persona cookie alone: the owner, then the user in the same context', async () => {
    const cookieOnly = mock.identities([webOrigin]).map(({ loginHint: _, ...identity }) => identity)
    const kit = kitOf(cookieOnly, 'cookie')
    const before = signInEvents().length
    try {
      expect(await aThenB(kit)).toEqual({ first: 'owner@personas.test', second: 'user@personas.test' })
      expect(signInEvents().slice(before)).toEqual([
        expect.objectContaining({ persona: 'owner', detail: 'cookie' }),
        expect.objectContaining({ persona: 'user', detail: 'cookie' }),
      ])
    } finally {
      await kit.close()
    }
  }, 60_000)
})

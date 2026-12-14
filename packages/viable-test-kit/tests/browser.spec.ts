import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import type { IncomingMessage, Server, ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { configureLog, logConfig } from '@owlmeans/log'
import { TestLevel } from '@owlmeans/viable-common'
import { TEST_ARTIFACTS_SIDECAR } from '../src/browser/consts.js'
import type { TestArtifactsSidecar, TestBrowserSession } from '../src/browser/types.js'
import { TestKitMisconfigured } from '../src/errors.js'
import { makeTestKit } from '../src/kit.js'
import type { TestKit } from '../src/kit/types.js'
import { createRelayModel } from '../src/model/relay.js'

/**
 * The browser part on a loopback harness: a web app whose signed-in areas show the gate's loading
 * state and then the sign-in screen, an IAM on another origin with a persona picker and login_hint
 * auto-approval, and a dialog with an entry animation. Offline — the locally installed Chromium.
 */

const dir = mkdtempSync(join(tmpdir(), 'viable-test-kit-browser-'))
const artifacts = join(dir, 'artifacts')
const hints: string[] = []
let web: Server
let iam: Server
let webOrigin = ''
let iamOrigin = ''
let kit: TestKit
let level: ReturnType<typeof logConfig>['level']

const page = (body: string): string => `<!doctype html><html data-consent="idle"><head><title>harness</title></head><body>${body}</body></html>`
const send = (res: ServerResponse, html: string, headers: Record<string, string> = {}): void => {
  res.writeHead(200, { 'content-type': 'text/html', ...headers }).end(html)
}

const dialogPage = page(`
<style>
  @keyframes enter { from { opacity: 0; transform: scale(.8) } to { opacity: 1; transform: scale(1) } }
  [data-slot="dialog-overlay"] { position: fixed; inset: 0; background: rgba(0,0,0,.4) }
  [role="dialog"] { position: fixed; left: 40%; top: 30%; width: 300px; height: 200px; background: white; animation: enter 600ms ease-out }
</style>
<div data-slot="dialog-overlay" data-state="open" onclick="window.closeDialog()"></div>
<div role="dialog" aria-label="Edit task" data-state="open" data-record-dialog="">
  <p>Task</p><button data-slot="dialog-close" onclick="window.closeDialog()">Close</button>
</div>
<script>
  window.__ended = false;
  document.querySelector('[role="dialog"]').addEventListener('animationend', () => { window.__ended = true });
  window.closeDialog = () => { document.querySelectorAll('[data-state="open"]').forEach(node => node.remove()) };
</script>`)

const webRoute = (req: IncomingMessage, res: ServerResponse): void => {
  const url = new URL(req.url ?? '/', webOrigin)
  const signed = (req.headers.cookie ?? '').includes('signed=1')
  if (url.pathname === '/admin' || url.pathname === '/frontoffice') {
    if (signed) {
      send(res, page(`<main id="area">${url.pathname} area</main><script>console.log('harness ready')</script>`))
    } else {
      // The area a visitor was turned away from is where the dispatcher returns them after signing in.
      send(res, page('<div data-require-auth="checking"><div role="status" data-panel-loading>Loading</div></div><script>setTimeout(() => location.replace("/dispatcher"), 300)</script>'),
        { 'set-cookie': `from=${url.pathname}; Path=/` })
    }

    return
  }
  if (url.pathname === '/dispatcher') {
    const code = url.searchParams.get('code')
    if (code != null) {
      const from = /(?:^|; )from=([^;]+)/.exec(req.headers.cookie ?? '')?.[1] ?? '/admin'
      send(res, page(`<script>location.replace(${JSON.stringify(from)})</script>`), { 'set-cookie': `signed=1; Path=/` })

      return
    }
    const authorize = `${iamOrigin}/auth?client_id=harness&redirect_uri=`
    send(res, page(`<label><input type="checkbox" data-login-terms> Terms</label>
      <button data-login-method="oidc" onclick="location.href='${authorize}' + encodeURIComponent(location.origin + '/dispatcher')">Sign in</button>`))

    return
  }
  if (url.pathname === '/dialog') {
    send(res, dialogPage)

    return
  }
  send(res, page('<h1>Home</h1>'))
}

const iamRoute = (req: IncomingMessage, res: ServerResponse): void => {
  const url = new URL(req.url ?? '/', iamOrigin)
  const back = url.searchParams.get('redirect_uri') ?? ''
  const hint = url.searchParams.get('login_hint')
  if (hint != null) {
    hints.push(hint)
    res.writeHead(302, { location: `${back}?code=${encodeURIComponent(hint)}` }).end()

    return
  }
  send(res, page(['owner', 'user'].map(persona =>
    `<button onclick="location.href='${back}?code=${persona}'">${persona === 'owner' ? 'Owner' : 'User'}</button>`).join('')))
}

const listen = async (server: Server): Promise<string> => {
  await new Promise<void>(resolve => { server.listen(0, '127.0.0.1', resolve) })

  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`
}

beforeAll(async () => {
  level = logConfig().level
  configureLog({ level: 'silent' })
  web = createServer(webRoute)
  iam = createServer(iamRoute)
  webOrigin = await listen(web)
  iamOrigin = await listen(iam)
  const identities = join(dir, 'identities.json')
  writeFileSync(identities, JSON.stringify([
    { persona: 'owner', label: 'Owner', issuer: iamOrigin },
    { persona: 'user', loginHint: 'user', issuer: iamOrigin },
  ]))
  kit = makeTestKit({
    level: TestLevel.E2e,
    env: {
      level: TestLevel.E2e,
      apps: [{ name: 'main', webUrl: webOrigin, apiUrl: `${webOrigin}/api` }],
      identities,
      artifacts,
      chromiumArgs: ['--disable-dev-shm-usage', '--disable-gpu'],
      missing: [],
    },
    model: createRelayModel('', 'not used'),
  })
})
afterAll(async () => {
  await kit.close()
  await new Promise<void>(resolve => { web.close(() => { resolve() }) })
  await new Promise<void>(resolve => { iam.close(() => { resolve() }) })
  rmSync(dir, { recursive: true, force: true })
  configureLog({ level })
})

const withSession = async (work: (session: TestBrowserSession) => Promise<void>): Promise<void> => {
  const session = await kit.browser.open()
  try {
    await work(session)
  } finally {
    await session.close()
  }
}

describe('viable-test-kit — browser', () => {
  test('a fresh page has the fixed viewport, locale, time zone and reduced motion', async () => {
    await withSession(async session => {
      await session.goto('/')
      expect(session.page.viewportSize()).toEqual({ width: 1280, height: 800 })
      expect(await session.page.evaluate('navigator.language')).toBe('en-US')
      expect(await session.page.evaluate('Intl.DateTimeFormat().resolvedOptions().timeZone')).toBe('UTC')
      expect(await session.page.evaluate('matchMedia("(prefers-reduced-motion: reduce)").matches')).toBe(true)
    })
  }, 60_000)

  test('a signed-out visitor meets the gate\'s loading state, then the sign-in screen', async () => {
    await withSession(async session => {
      expect(await kit.browser.signedOutGate(session, '/admin')).toEqual({ loading: true, signIn: true })
    })
  }, 60_000)

  test('signs in through the IAM picker by the persona\'s label', async () => {
    await withSession(async session => {
      await kit.signIn(session, 'owner')
      expect(new URL(session.page.url()).pathname).toBe('/admin')
      expect(await session.page.locator('#area').textContent()).toBe('/admin area')
    })
  }, 60_000)

  test('after a signed-out gate, a sign-in without a path starts at that gate — and lands there', async () => {
    await withSession(async session => {
      expect(await kit.browser.signedOutGate(session, '/frontoffice')).toEqual({ loading: true, signIn: true })
      await kit.signIn(session, 'owner')
      expect(new URL(session.page.url()).pathname).toBe('/frontoffice')
      expect(await session.page.locator('#area').textContent()).toBe('/frontoffice area')
    })
    // A `path` still wins over the gate.
    await withSession(async session => {
      await kit.browser.signedOutGate(session, '/frontoffice')
      await kit.signIn(session, 'owner', { path: '/admin' })
      expect(await session.page.locator('#area').textContent()).toBe('/admin area')
    })
  }, 60_000)

  test('signs in by login_hint auto-approval', async () => {
    await withSession(async session => {
      await kit.signIn(session, 'user')
      expect(hints).toContain('user')
      expect(await session.page.locator('#area').count()).toBe(1)
    })
  }, 60_000)

  test('a persona without an identity is refused; the guest is left as it is', async () => {
    await withSession(async session => {
      await expect(kit.signIn(session, 'operator')).rejects.toBeInstanceOf(TestKitMisconfigured)
      await kit.signIn(session, 'guest')
    })
  }, 60_000)

  test('waits out a dialog\'s entry animation, closes it, and clicks outside it', async () => {
    await withSession(async session => {
      await session.goto('/dialog')
      const dialogs = kit.browser.dialogs(session)
      const dialog = await dialogs.wait({ name: 'Edit task' })
      expect(await session.page.evaluate('window.__ended')).toBe(true)
      await dialogs.close(dialog)
      expect(await session.page.locator('[role="dialog"]').count()).toBe(0)

      await session.goto('/dialog')
      await dialogs.clickOutside()
      expect(await session.page.locator('[role="dialog"]').count()).toBe(0)
    })
  }, 60_000)

  test('captures screenshot, console and network into the artifacts sidecar the executor reads', async () => {
    await withSession(async session => {
      await kit.signIn(session, 'owner')
      const saved = await kit.browser.capture(session, 'owner sees the admin area [AC:US-1/C1]', 'tests/e2e/admin.test.ts')

      expect(saved.map(artifact => artifact.kind)).toEqual(['screenshot', 'console', 'network'])
      const sidecar = JSON.parse(readFileSync(join(artifacts, TEST_ARTIFACTS_SIDECAR), 'utf8')) as TestArtifactsSidecar
      expect(sidecar.version).toBe(1)
      expect(sidecar.artifacts).toHaveLength(3)
      expect(sidecar.artifacts[0]).toMatchObject({ name: 'owner sees the admin area [AC:US-1/C1]', file: 'tests/e2e/admin.test.ts', kind: 'screenshot' })
      for (const artifact of sidecar.artifacts) expect(existsSync(artifact.path)).toBe(true)
      const lines = JSON.parse(readFileSync(sidecar.artifacts[1]!.path, 'utf8')) as { text: string }[]
      expect(lines.some(line => line.text === 'harness ready')).toBe(true)
      const exchanges = JSON.parse(readFileSync(sidecar.artifacts[2]!.path, 'utf8')) as { url: string }[]
      expect(exchanges.every(exchange => !exchange.url.includes('?'))).toBe(true)
    })
  }, 60_000)
})

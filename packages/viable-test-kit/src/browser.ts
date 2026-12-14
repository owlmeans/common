import { test as bunTest } from 'bun:test'
import { join, resolve } from 'node:path'
import type { Page, Route } from 'playwright'
import { browserHelper, makePageHelper } from '@owlmeans/test-ui'
import { logger } from '@owlmeans/log'
import { TestEnv } from '@owlmeans/viable-common'
import type { TestStackApp } from '@owlmeans/viable-common'
import { makeArtifactWriter } from './browser/artifacts.js'
import { callerHelper } from './browser/caller.js'
import { makeSessionCapture } from './browser/capture.js'
import {
  DISPATCHER_SEGMENT, LOGIN_METHOD_SELECTOR, LOGIN_TERMS_SELECTOR, MARKETING_CONSENT_SELECTOR, PANEL_LOADING_SELECTOR,
  REQUIRE_AUTH_SELECTOR, TEST_ARTIFACTS_DEFAULT_DIR, TEST_BROWSER_LOCALE, TEST_BROWSER_TEST_TIMEOUT_MS,
  TEST_BROWSER_TIMEZONE, TEST_BROWSER_VIEWPORT, TEST_SETTLE_TIMEOUT_MS, TEST_SIGN_IN_TIMEOUT_MS,
} from './browser/consts.js'
import { makeRecordDialogHelper } from './browser/dialog.js'
import { testIdentitiesHelper } from './browser/identities.js'
import type { TestBrowserKit, TestBrowserKitOptions, TestBrowserSession, TestIdentity } from './browser/types.js'
import type { ArtifactWriter } from './browser/types.local.js'
import { testEnvHelper } from './env.js'
import { TestKitMisconfigured } from './errors.js'
import { personaHelper } from './personas.js'

const log = logger('viable-test-kit:browser')

export const createTestBrowserKit = (opts: TestBrowserKitOptions): TestBrowserKit => {
  let launched = false
  let identities: TestIdentity[] | null = null
  let writer: ArtifactWriter | null = null
  let watchers = 0
  /** The URL `signedOutGate` last opened on a page: where a `signIn` with no `path` starts on it. */
  const gated = new WeakMap<Page, string>()

  const isSession = (target: Page | TestBrowserSession): target is TestBrowserSession =>
    (target as Partial<TestBrowserSession>).page != null && typeof (target as Partial<TestBrowserSession>).console === 'function'
  const pageOf = (target: Page | TestBrowserSession): Page => isSession(target) ? target.page : target

  const withSlash = (url: string): string => url.endsWith('/') ? url : `${url}/`
  const urlOf = (app: TestStackApp | null, path: string): string => {
    if (/^[a-z][a-z0-9+.-]*:/i.test(path)) return path
    if (app == null) throw new TestKitMisconfigured(`no test stack app to resolve "${path}" against (${TestEnv.Apps})`)

    return path.startsWith('/') ? new URL(path, new URL(app.webUrl).origin).href : new URL(path, withSlash(app.webUrl)).href
  }

  const appOf = (name?: string | null): TestStackApp | null =>
    opts.apps().length === 0 ? null : testEnvHelper.app(opts.apps(), name)

  const open: TestBrowserKit['open'] = async (openOpts = {}) => {
    launched = true
    const browser = await browserHelper.launchBrowser({ args: [...(opts.chromiumArgs ?? [])] })
    const app = appOf(openOpts.app)
    const context = await browser.newContext({
      viewport: { ...(openOpts.viewport ?? opts.viewport ?? TEST_BROWSER_VIEWPORT) },
      locale: openOpts.locale ?? opts.locale ?? TEST_BROWSER_LOCALE,
      timezoneId: openOpts.timezoneId ?? opts.timezoneId ?? TEST_BROWSER_TIMEZONE,
      reducedMotion: 'reduce',
    })
    const page = await context.newPage()
    const capture = makeSessionCapture(page)
    let closed = false

    return {
      page,
      context,
      app,
      console: capture.console,
      network: capture.network,
      goto: async (path = '/') => { await page.goto(urlOf(app, path), { waitUntil: 'domcontentloaded' }) },
      close: async () => {
        if (closed) return
        closed = true
        await context.close().catch(() => undefined)
      },
    }
  }

  const identitiesOf: TestBrowserKit['identities'] = () => {
    if (identities != null) return identities
    const path = opts.identities ?? process.env[TestEnv.Identities]?.trim()
    identities = path == null || path === '' ? [] : testIdentitiesHelper.read(path)

    return identities
  }

  const signIn: TestBrowserKit['signIn'] = async (target, persona, signOpts = {}) => {
    const page = pageOf(target)
    const known = personaHelper.lookup(opts.personas(), persona)
    const key = typeof persona === 'string' ? persona : persona.key
    if (known?.signedIn === false) return
    const identity = identitiesOf().find(entry => entry.persona === key)
    if (identity == null) {
      throw new TestKitMisconfigured(`no sign-in identity for persona "${key}" (${TestEnv.Identities})`)
    }
    const app = appOf(identity.app ?? known?.app ?? (isSession(target) ? target.app?.name : null))
    if (known == null && signOpts.path == null && gated.get(page) == null) {
      // An identity no persona lists has no area to start from: the home page shows no sign-in, and the wait for
      // its methods only times out (4.1-A-r14). Say so at once.
      const listed = opts.personas().filter(each => each.signedIn !== false).map(each => each.key).join(', ')
      throw new TestKitMisconfigured(`persona "${key}" has no area in this app to sign in from — sign in as one it lists (${listed}), or pass \`path\``)
    }
    const timeout = signOpts.timeoutMs ?? TEST_SIGN_IN_TIMEOUT_MS
    const context = page.context()
    if (identity.cookie != null) {
      const { name, value, domain, path, url } = identity.cookie
      await context.addCookies([domain != null
        ? { name, value, domain, path: path ?? '/' }
        : { name, value, url: url ?? identity.issuer ?? urlOf(app, '/') }])
    }
    const hint = identity.loginHint
    const issuer = identity.issuer
    const authorizing = (url: URL): boolean => issuer != null && url.href.startsWith(issuer)
      && url.searchParams.has('client_id') && url.searchParams.has('redirect_uri')
    const addHint = async (route: Route): Promise<void> => {
      const url = new URL(route.request().url())
      if (hint != null && !url.searchParams.has('login_hint')) url.searchParams.set('login_hint', hint)
      await route.continue({ url: url.href })
    }
    if (hint != null && issuer != null) await context.route(authorizing, addHint)
    try {
      // The gate the test just met is where the person signs in from — and where they land after it.
      const start = signOpts.path != null ? urlOf(app, signOpts.path) : gated.get(page) ?? urlOf(app, known?.path ?? '/')
      await page.goto(start, { waitUntil: 'domcontentloaded' })
      const helper = makePageHelper(page)
      await helper.acceptConsent()
      const methods = page.locator(LOGIN_METHOD_SELECTOR)
      await methods.first().waitFor({ state: 'visible', timeout })
      const terms = page.locator(LOGIN_TERMS_SELECTOR).first()
      if (await terms.count() > 0 && !await terms.isChecked()) await terms.check()
      const webOrigin = app != null ? new URL(app.webUrl).origin : new URL(page.url()).origin
      const returned = (url: URL): boolean => url.origin === webOrigin && !url.pathname.includes(DISPATCHER_SEGMENT)
      const back = page.waitForURL(returned, { timeout })
      back.catch(() => undefined)
      await (signOpts.method != null ? page.locator(`[data-login-method="${signOpts.method}"]`) : methods.first()).click()
      const picker = page.getByRole('button', { name: identity.label ?? key, exact: true })
      const first = await Promise.race([
        back.then(() => 'back' as const),
        picker.waitFor({ state: 'visible', timeout }).then(() => 'picker' as const, () => 'back' as const),
      ])
      if (first === 'picker' && !returned(new URL(page.url()))) await picker.click({ timeout })
      await back
      // The post-sign-in consent step shows only when something is pending: look once the landing has
      // settled, rather than wait out the helper's own timeout on every sign-in that has none.
      await page.waitForLoadState('networkidle', { timeout: TEST_SETTLE_TIMEOUT_MS }).catch(() => undefined)
      if (await page.locator(MARKETING_CONSENT_SELECTOR).count() > 0) await helper.answerMarketingConsent({ timeout })
      await page.locator(REQUIRE_AUTH_SELECTOR).first().waitFor({ state: 'detached', timeout })
    } finally {
      if (hint != null && issuer != null) await context.unroute(authorizing, addHint).catch(() => undefined)
    }
  }

  const signedOutGate: TestBrowserKit['signedOutGate'] = async (target, path, gateOpts = {}) => {
    const page = pageOf(target)
    const timeout = gateOpts.timeoutMs ?? TEST_SIGN_IN_TIMEOUT_MS
    let loading = false
    // The gate's loading state lives only until the page leaves for the dispatcher, so it is reported
    // from inside the page as it appears, through a binding that survives the navigation.
    const binding = `__viableTestKitGate${watchers++}`
    await page.exposeBinding(binding, () => { loading = true })
    await page.addInitScript(`(() => {
      let reported = false;
      const look = () => {
        if (reported || document.querySelector('${REQUIRE_AUTH_SELECTOR}, ${PANEL_LOADING_SELECTOR}') == null) return;
        const report = window['${binding}'];
        if (typeof report === 'function') { reported = true; report(); }
      };
      new MutationObserver(look).observe(document, { childList: true, subtree: true, attributes: true });
    })()`)
    const app = isSession(target) ? target.app : appOf()
    const url = urlOf(app, path)
    gated.set(page, url)
    await page.goto(url, { waitUntil: 'domcontentloaded' })
    const signIn = await page.locator(LOGIN_METHOD_SELECTOR).first().waitFor({ state: 'visible', timeout })
      .then(() => true, () => false)

    return { loading, signIn }
  }

  const capture: TestBrowserKit['capture'] = async (session, name, file) => {
    writer ??= makeArtifactWriter(resolve(opts.artifacts ?? process.env[TestEnv.Artifacts]?.trim()
      ?? join(process.cwd(), TEST_ARTIFACTS_DEFAULT_DIR)))

    return await writer.write(session, name, file)
  }

  const test: TestBrowserKit['test'] = (name, body, testOpts = {}) => {
    const file = testOpts.file ?? callerHelper.file()
    bunTest(name, async () => {
      const session = await open({ ...(testOpts.app != null ? { app: testOpts.app } : {}) })
      try {
        if (testOpts.persona != null) await signIn(session, testOpts.persona)
        await body(session)
      } catch (error) {
        await capture(session, name, file).catch(failure => { log.warn('Could not save a failed test\'s artifacts', failure) })
        throw error
      } finally {
        await session.close()
      }
    }, testOpts.timeoutMs ?? TEST_BROWSER_TEST_TIMEOUT_MS)
  }

  const close: TestBrowserKit['close'] = async () => {
    if (!launched) return
    launched = false
    await browserHelper.closeBrowser()
  }

  return {
    open, signIn, signedOutGate, dialogs: target => makeRecordDialogHelper(pageOf(target)), test, capture,
    identities: identitiesOf, close,
  }
}

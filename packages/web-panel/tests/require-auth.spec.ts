import { afterAll, describe, expect, test } from 'bun:test'
import { browserHelper } from '@owlmeans/test-ui'
import { HARNESS_URL } from './context.js'

// Browser work does not fit the 5s default: a cold harness compiles the app on first request.
const TIMEOUT = 45_000

const ORIGIN = HARNESS_URL.replace(/\/$/, '')

afterAll(async () => {
  await browserHelper.closeBrowser()
})

/**
 * Watches every document of the tab from its first byte: which of `selectors` was EVER attached,
 * recorded in `sessionStorage` so the record survives the redirect to the dispatcher. A check made
 * after the page settled cannot see a frame that was painted and replaced — this can.
 */
const WATCH = (selectors: string[]) => {
  const seen = (): void => {
    for (const selector of selectors) {
      if (document.querySelector(selector) != null) {
        sessionStorage.setItem(`seen:${selector}`, location.pathname)
      }
    }
  }
  new MutationObserver(seen).observe(document, { childList: true, subtree: true, attributes: true })
}

const WATCHED = ['#guarded-shell', '#guarded-secret', '#landing-guarded-shell', '[data-require-auth]', '[data-login-screen]']

const open = async () => {
  const browser = await browserHelper.launchBrowser()
  const context = await browser.newContext()
  await context.addInitScript(WATCH, WATCHED)
  const page = await context.newPage()
  page.setDefaultTimeout(30_000)

  return { page, close: async () => { await context.close() } }
}

type Page = Awaited<ReturnType<typeof open>>['page']

const seen = async (page: Page, selector: string): Promise<string | null> =>
  await page.evaluate(key => sessionStorage.getItem(key), `seen:${selector}`)

const parkedRecord = async (page: Page): Promise<unknown> =>
  await page.evaluate(() => (globalThis as unknown as { __parkedRecord: () => Promise<unknown> }).__parkedRecord())

/**
 * Storage that refuses the flow state's writes — what a full quota or a blocked store does to the
 * one record a gate parks. Everything else the page keeps (the session included) is written as ever.
 */
const REFUSE_FLOW_WRITES = () => {
  const put = IDBObjectStore.prototype.put
  IDBObjectStore.prototype.put = function (this: IDBObjectStore, value: unknown, key?: IDBValidKey) {
    if (typeof key === 'string' && key.startsWith('state:flow:')) {
      throw new DOMException('The flow state is refused', 'QuotaExceededError')
    }

    return put.call(this, value, key)
  }
}

const forget = async (page: Page): Promise<void> => {
  await page.evaluate(keys => keys.forEach(key => sessionStorage.removeItem(`seen:${key}`)), WATCHED)
}

describe('@owlmeans/web-panel — RequireAuth', () => {
  test('a signed-out visitor never sees the guarded tree and is sent to the dispatcher, replacing the page', async () => {
    const { page, close } = await open()
    try {
      await page.goto(`${ORIGIN}/prefs`, { waitUntil: 'domcontentloaded' })
      await page.waitForSelector('#prefs')
      await page.goto(`${ORIGIN}/guarded`, { waitUntil: 'domcontentloaded' })
      await page.waitForURL(url => url.pathname === '/dispatcher')
      await page.waitForSelector('[data-login-screen]')

      expect(await seen(page, '#guarded-shell')).toBeNull()
      expect(await seen(page, '#guarded-secret')).toBeNull()
      expect(await seen(page, '[data-require-auth]')).toBe('/guarded')
      // The screen the visitor asked for waits for them after sign-in.
      expect(await page.evaluate(() => (globalThis as unknown as { __parked: () => Promise<string | null> }).__parked()))
        .toBe('web-panel-test:web:guarded-home')
      // An alias `target` parks exactly what it always did: the screen, no parameters, no query.
      expect(await parkedRecord(page)).toEqual({ entrypoint: 'web-panel-test:web:guarded-home', params: null, query: {} })

      // Replaced, not pushed: Back returns to where the visitor was, not to a page that would only
      // send them to sign-in again.
      await page.goBack({ waitUntil: 'domcontentloaded' })
      await page.waitForURL(url => url.pathname === '/prefs')
    } finally {
      await close()
    }
  }, TIMEOUT)

  test('a whole `landing` is preferred over `target`: the screen, its parameter and its query wait for the visitor', async () => {
    const { page, close } = await open()
    try {
      await page.goto(`${ORIGIN}/prefs`, { waitUntil: 'domcontentloaded' })
      await page.waitForSelector('#prefs')
      await page.goto(`${ORIGIN}/landing-guarded/r-7?tab=notes`, { waitUntil: 'domcontentloaded' })
      await page.waitForURL(url => url.pathname === '/dispatcher')
      await page.waitForSelector('[data-login-screen]')

      expect(await seen(page, '#landing-guarded-shell')).toBeNull()
      expect(await parkedRecord(page)).toEqual({
        entrypoint: 'web-panel-test:web:landing-record', params: { id: 'r-7' }, query: { tab: 'notes' },
      })
    } finally {
      await close()
    }
  }, TIMEOUT)

  test('a park the storage refuses is logged as an error, and the visitor still leaves for sign-in', async () => {
    const browser = await browserHelper.launchBrowser()
    const context = await browser.newContext()
    await context.addInitScript(REFUSE_FLOW_WRITES)
    const page = await context.newPage()
    page.setDefaultTimeout(30_000)
    const errors: string[] = []
    page.on('console', message => { if (message.type() === 'error') errors.push(message.text()) })
    try {
      await page.goto(`${ORIGIN}/prefs`, { waitUntil: 'domcontentloaded' })
      await page.waitForSelector('#prefs')
      await page.goto(`${ORIGIN}/landing-guarded/r-7`, { waitUntil: 'domcontentloaded' })
      await page.waitForURL(url => url.pathname === '/dispatcher')

      expect(errors.some(text => text.includes('Could not park the screen to land on after sign-in'))).toBe(true)
    } finally {
      await context.close()
    }
  }, TIMEOUT)

  test('a signed-in person gets the guarded tree, and an in-app navigation inside it never shows the loading state', async () => {
    const { page, close } = await open()
    try {
      await page.goto(`${ORIGIN}/prefs`, { waitUntil: 'domcontentloaded' })
      await page.waitForSelector('#prefs')
      await page.evaluate(() => (globalThis as unknown as { __signIn: () => Promise<void> }).__signIn())

      await page.goto(`${ORIGIN}/guarded`, { waitUntil: 'domcontentloaded' })
      await page.waitForSelector('#guarded-secret')
      expect(new URL(page.url()).pathname).toBe('/guarded')
      expect(await page.locator('[data-require-auth]').count()).toBe(0)

      // The session is in memory now: a remount of the gate answers at once, with no loading frame.
      await forget(page)
      await page.locator('#to-guarded-other').click()
      await page.waitForSelector('#guarded-other')
      expect(await seen(page, '[data-require-auth]')).toBeNull()
      expect(new URL(page.url()).pathname).toBe('/guarded/other')
    } finally {
      await close()
    }
  }, TIMEOUT)

  test('a guarded screen with no RequireAuth is refused by the route renderer: the dispatcher replaces it', async () => {
    const { page, close } = await open()
    try {
      await page.goto(`${ORIGIN}/prefs`, { waitUntil: 'domcontentloaded' })
      await page.waitForSelector('#prefs')
      await page.goto(`${ORIGIN}/bare-guarded`, { waitUntil: 'domcontentloaded' })
      await page.waitForURL(url => url.pathname === '/dispatcher')
      await page.goBack({ waitUntil: 'domcontentloaded' })
      await page.waitForURL(url => url.pathname === '/prefs')
    } finally {
      await close()
    }
  }, TIMEOUT)

  test('screens outside it — the dispatcher and an open screen — never show its loading state', async () => {
    const { page, close } = await open()
    try {
      await page.goto(`${ORIGIN}/dispatcher`, { waitUntil: 'domcontentloaded' })
      await page.waitForSelector('[data-login-screen]')
      await page.goto(`${ORIGIN}/prefs`, { waitUntil: 'domcontentloaded' })
      await page.waitForSelector('#prefs')

      expect(await seen(page, '[data-require-auth]')).toBeNull()
      expect(new URL(page.url()).pathname).toBe('/prefs')
    } finally {
      await close()
    }
  }, TIMEOUT)
})

describe('@owlmeans/web-panel — PanelLoading', () => {
  test('announces itself at once and shows its spinner only after the delay', async () => {
    const { page, close } = await open()
    try {
      await page.goto(`${ORIGIN}/loading`, { waitUntil: 'domcontentloaded' })
      const status = page.locator('[data-panel-loading]')
      await status.waitFor({ state: 'attached' })
      expect(await status.getAttribute('role')).toBe('status')
      expect((await status.textContent())?.trim()).toBe('Loading…')

      await page.locator('[data-panel-loading-spinner]').waitFor({ state: 'attached', timeout: 5_000 })
    } finally {
      await close()
    }
  }, TIMEOUT)

  test('the spinner waits out the delay after the status region appears', async () => {
    const browser = await browserHelper.launchBrowser()
    const context = await browser.newContext()
    await context.addInitScript(() => {
      const times: Record<string, number> = {}
      ;(globalThis as unknown as { __loadingTimes: Record<string, number> }).__loadingTimes = times
      new MutationObserver(() => {
        if (times.status == null && document.querySelector('[data-panel-loading]') != null) times.status = performance.now()
        if (times.spinner == null && document.querySelector('[data-panel-loading-spinner]') != null) times.spinner = performance.now()
      }).observe(document, { childList: true, subtree: true })
    })
    const page = await context.newPage()
    try {
      await page.goto(`${ORIGIN}/loading`, { waitUntil: 'domcontentloaded' })
      await page.locator('[data-panel-loading-spinner]').waitFor({ state: 'attached', timeout: 5_000 })
      const times = await page.evaluate(() => (globalThis as unknown as { __loadingTimes: Record<string, number> }).__loadingTimes)
      expect(times.spinner! - times.status!).toBeGreaterThanOrEqual(250)
    } finally {
      await context.close()
    }
  }, TIMEOUT)
})

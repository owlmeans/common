import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { browserHelper } from '@owlmeans/test-ui'
import type { Page } from '@owlmeans/test-ui'
import { HARNESS_URL } from './context.js'

// Browser work does not fit the 5s default: a cold harness compiles the app on first request.
const TIMEOUT = 30_000

const GUARD_URL = new URL('guard/', HARNESS_URL).toString()

const open = async (page: Page, screen: string): Promise<void> => {
  await page.goto(GUARD_URL)
  await page.waitForSelector('#guard-nav')
  await page.click(`#to-${screen}`)
}

const path = (page: Page): string => new URL(page.url()).pathname

afterAll(async () => {
  await browserHelper.closeBrowser()
})

// A cold Vite server optimizes dependencies on the first request and may reload the page.
beforeAll(async () => {
  await browserHelper.withPage(async page => { await page.goto(GUARD_URL); await page.waitForSelector('#guard-nav') })
}, TIMEOUT)

describe('@owlmeans/client — a guarded screen judged by its guards\' client half', () => {
  test('an open screen renders and stays', async () => {
    await browserHelper.withPage(async page => {
      await open(page, 'open')
      await page.waitForSelector('#open')
      await page.waitForTimeout(500)
      expect(path(page)).toBe('/guard/open')
    })
  }, TIMEOUT)

  test('any guard holding a session admits the screen', async () => {
    await browserHelper.withPage(async page => {
      await open(page, 'admitted')
      await page.waitForSelector('#admitted')
      await page.waitForTimeout(500)
      expect(path(page)).toBe('/guard/admitted')
    })
  }, TIMEOUT)

  test('no guard holding a session refuses the screen: the dispatcher replaces the page', async () => {
    await browserHelper.withPage(async page => {
      await open(page, 'refused')
      await page.waitForURL(url => url.pathname === '/guard/dispatcher')
      // Replaced, not pushed: Back returns to the page before the refused screen.
      await page.goBack({ waitUntil: 'domcontentloaded' })
      await page.waitForURL(url => url.pathname === '/guard/')
    })
  }, TIMEOUT)

  test('a guard that cannot answer counts as holding no session', async () => {
    await browserHelper.withPage(async page => {
      await open(page, 'failing')
      await page.waitForURL(url => url.pathname === '/guard/dispatcher')
    })
  }, TIMEOUT)

  test('a component that claims the refusal answers it: the renderer stands down', async () => {
    await browserHelper.withPage(async page => {
      await open(page, 'claimed')
      await page.waitForSelector('#claimed')
      await page.waitForTimeout(1_000)
      expect(path(page)).toBe('/guard/claimed')
    })
  }, TIMEOUT)
})

describe('@owlmeans/client — a navigation to another service\'s address', () => {
  test('`replace` swaps the history entry there too', async () => {
    await browserHelper.withPage(async page => {
      await open(page, 'leave')
      await page.click('#go-away')
      await page.waitForURL(url => url.pathname === '/guard/away')
      await page.goBack({ waitUntil: 'domcontentloaded' })
      await page.waitForURL(url => url.pathname === '/guard/')
    })
  }, TIMEOUT)
})

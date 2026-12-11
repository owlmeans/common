import { afterAll, describe, expect, test } from 'bun:test'
import { browserHelper } from '@owlmeans/test-ui'
import type { Page } from '@owlmeans/test-ui'
import { HARNESS_URL } from './context.js'

// Browser work does not fit the 5s default: a cold harness compiles the app on first request.
const TIMEOUT = 30_000

afterAll(async () => {
  await browserHelper.closeBrowser()
})

const url = (path: string): string => `${HARNESS_URL.replace(/\/$/, '')}${path}`

interface Opened { page: Page, close: () => Promise<void> }

/** The harness's `/network` screen in a fresh browser context: a desktop mouse screen, or a phone. */
const at = async (path: string, phone = false): Promise<Opened> => {
  const browser = await browserHelper.launchBrowser()
  const context = await browser.newContext(phone
    ? { viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true }
    : { viewport: { width: 1280, height: 800 } })
  const page = await context.newPage()
  await page.goto(url(path), { waitUntil: 'domcontentloaded' })
  await page.locator('#network-status').waitFor()

  return { page, close: () => context.close() }
}

// A harness control is pressed in the page: the modal overlay or a toast may cover it, and would
// take a pointer click itself.
const press = async (page: Page, selector: string) =>
  page.evaluate(sel => document.querySelector<HTMLButtonElement>(sel)?.click(), selector)

const stateIs = async (page: Page, state: string) =>
  page.waitForFunction(s => document.querySelector('#net-state')?.textContent === s, state)

const retriedCount = async (page: Page, count: number) =>
  page.waitForFunction(n => document.querySelector('#net-retried')?.textContent === String(n), count)

const retryDisabled = async (page: Page, disabled: boolean) => page.waitForFunction(
  d => document.querySelector<HTMLButtonElement>('[data-network-retry-action]')?.disabled === d, disabled
)

describe('@owlmeans/web-panel — the network notice and reload dialog', () => {
  test('an unstable connection shows ONE notice that outlives a quick recovery by its minimum time', async () => {
    const { page, close } = await at('/network')
    try {
      await press(page, '#net-unstable')
      const notice = page.locator('[data-sonner-toast] [data-network-notice]')
      await notice.waitFor({ state: 'visible' })
      const shownAt = Date.now()

      // Every retry reports again — the same toast is updated in place, never a second one.
      await press(page, '#net-unstable')
      await page.waitForTimeout(100)
      expect(await page.locator('[data-network-notice]').count()).toBe(1)
      expect(await page.locator('[data-sonner-toast]').count()).toBe(1)
      expect(await page.locator('[data-sonner-toast]').getAttribute('data-type')).toBe('warning')
      expect(await notice.textContent()).toBe('Your connection looks unstable. Retrying…')

      // The call answered at once — the notice still stays for its minimum time, then goes.
      await press(page, '#net-online')
      await stateIs(page, 'online')
      await page.waitForTimeout(1500)
      expect(await notice.isVisible()).toBe(true)
      await notice.waitFor({ state: 'detached', timeout: 5000 })
      expect(Date.now() - shownAt).toBeGreaterThanOrEqual(2500)
      expect(await page.locator('[data-network-reload-dialog]').count()).toBe(0)
    } finally {
      await close()
    }
  }, TIMEOUT)

  test('the notice says why: a skipped poll waits, a retry retries, an unrepeated action may not have gone through', async () => {
    const { page, close } = await at('/network')
    try {
      const notice = page.locator('[data-sonner-toast] [data-network-notice]')
      await press(page, '#net-poll')
      await notice.waitFor({ state: 'visible' })
      expect(await notice.getAttribute('data-network-cause')).toBe('waiting')
      expect(await notice.textContent()).toBe('Your connection looks unstable. Waiting for it to recover…')

      await press(page, '#net-unstable')
      await page.waitForFunction(() => document.querySelector('[data-network-notice]')?.getAttribute('data-network-cause') === 'retrying')
      expect(await notice.textContent()).toBe('Your connection looks unstable. Retrying…')

      // An action that lost its connection and was not repeated outranks both, in place.
      await press(page, '#net-failed')
      await page.waitForFunction(() => document.querySelector('[data-network-notice]')?.getAttribute('data-network-cause') === 'failed')
      expect(await notice.textContent()).not.toContain('Retrying')
      expect(await notice.textContent()).toContain('may not have gone through')
      await press(page, '#net-unstable')
      await page.waitForTimeout(100)
      expect(await notice.getAttribute('data-network-cause')).toBe('failed')
      expect(await page.locator('[data-sonner-toast]').count()).toBe(1)
    } finally {
      await close()
    }
  }, TIMEOUT)

  test('lost opens the blocking dialog, the notice gives way, 44px actions on a phone, Reload reloads', async () => {
    const { page, close } = await at('/network', true)
    try {
      await press(page, '#net-unstable')
      const notice = page.locator('[data-network-notice]')
      await notice.waitFor({ state: 'visible' })
      await press(page, '#net-lost')

      const dialog = page.locator('[data-network-reload-dialog]')
      await dialog.waitFor({ state: 'visible' })
      expect(await dialog.textContent()).toContain('Can\'t reach the server')
      await notice.waitFor({ state: 'detached', timeout: 6000 })

      // Neither Escape nor a tap outside may close it: only its own actions do.
      await page.keyboard.press('Escape')
      expect(await dialog.isVisible()).toBe(true)
      await page.mouse.click(2, 2)
      expect(await dialog.isVisible()).toBe(true)

      for (const action of ['[data-network-retry-action]', '[data-network-reload-action]']) {
        const box = await page.locator(action).boundingBox()
        expect(box?.height ?? 0).toBeGreaterThanOrEqual(44)
      }
      expect(await page.locator('[data-network-retry-action]').isEnabled()).toBe(true)

      const [navigated] = await Promise.all([
        page.waitForEvent('load'),
        page.locator('[data-network-reload-action]').click(),
      ])
      expect(navigated).toBeTruthy()
      // A fresh boot: the in-memory status service starts `'online'` again.
      await page.locator('#network-status').waitFor()
      expect(await dialog.count()).toBe(0)
    } finally {
      await close()
    }
  }, TIMEOUT)

  test('Try again runs the retry, stays busy until the next answer, and offers itself again on a new failure', async () => {
    const { page, close } = await at('/network?lng=uk')
    try {
      await press(page, '#net-lost')
      const dialog = page.locator('[data-network-reload-dialog]')
      const retry = page.locator('[data-network-retry-action]')
      await dialog.waitFor({ state: 'visible' })
      expect(await dialog.textContent()).toContain('Сервер недоступний')
      expect(await retry.textContent()).toBe('Спробувати ще раз')

      await retry.click()
      await retriedCount(page, 1)
      await retryDisabled(page, true)
      // Still up while the retried calls run — closing now would read as "fixed".
      expect(await dialog.isVisible()).toBe(true)
      expect(await retry.getAttribute('aria-busy')).toBe('true')
      expect(await retry.textContent()).toBe('Пробуємо ще раз…')

      await press(page, '#net-lost')
      await retryDisabled(page, false)
      expect(await dialog.isVisible()).toBe(true)

      await retry.click()
      await retriedCount(page, 2)
      await press(page, '#net-online')
      await dialog.waitFor({ state: 'detached' })
    } finally {
      await close()
    }
  }, TIMEOUT)

  test('a lost socket keeps the network dialog closed, and the network dialog follows once it is back', async () => {
    const { page, close } = await at('/network')
    try {
      await press(page, '#socket-lost')
      await page.locator('[data-socket-reload-dialog]').waitFor({ state: 'visible' })
      await press(page, '#net-lost')
      await stateIs(page, 'lost')
      // Give a mount a moment it would otherwise use — the gate must hold, not merely lag.
      await page.waitForTimeout(200)
      expect(await page.locator('[data-network-reload-dialog]').count()).toBe(0)

      await press(page, '#socket-online')
      await page.locator('[data-socket-reload-dialog]').waitFor({ state: 'detached' })
      await page.locator('[data-network-reload-dialog]').waitFor({ state: 'visible' })
      expect(await page.locator('[role="alertdialog"]').count()).toBe(1)
    } finally {
      await close()
    }
  }, TIMEOUT)

  test('neither the notice nor the dialog mounts when the app has not opted in via cfg.http', async () => {
    const { page, close } = await at('/network?http=0')
    try {
      await press(page, '#net-unstable')
      await stateIs(page, 'unstable')
      await page.waitForTimeout(200)
      expect(await page.locator('[data-network-notice]').count()).toBe(0)

      await press(page, '#net-lost')
      await stateIs(page, 'lost')
      await page.waitForTimeout(200)
      expect(await page.locator('[data-network-reload-dialog]').count()).toBe(0)
    } finally {
      await close()
    }
  }, TIMEOUT)
})

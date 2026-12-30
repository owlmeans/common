import { afterAll, describe, expect, test } from 'bun:test'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { browserHelper } from '@owlmeans/test-ui'
import type { Page } from '@owlmeans/test-ui'
import { HARNESS_URL } from './context.js'

const TIMEOUT = 60_000
/** `CONTROLS_SHOTS_DIR=<dir>` also writes what a person looks at. */
const SHOTS = process.env.CONTROLS_SHOTS_DIR

afterAll(async () => { await browserHelper.closeBrowser() })

const WIDTHS = [
  { name: '1280', width: 1280, height: 900, phone: false },
  { name: '768', width: 768, height: 1024, phone: true },
  { name: '375', width: 375, height: 812, phone: true },
]

const at = async (path: string, width = WIDTHS[0]): Promise<{ page: Page, close: () => Promise<void> }> => {
  const browser = await browserHelper.launchBrowser()
  const context = await browser.newContext({
    viewport: { width: width.width, height: width.height }, ...(width.phone ? { hasTouch: true, isMobile: true } : {}),
  })
  const page = await context.newPage()
  await page.goto(`${HARNESS_URL.replace(/\/$/, '')}${path}`, { waitUntil: 'domcontentloaded' })
  await page.locator('#controls-page').waitFor()

  return { page, close: () => context.close() }
}

const shoot = async (page: Page, name: string): Promise<void> => {
  if (SHOTS != null) {
    mkdirSync(SHOTS, { recursive: true })
    await page.waitForTimeout(200)
    await page.screenshot({ path: join(SHOTS, `${name}.png`), fullPage: !name.startsWith('record') })
  }
}

type Speak = 'resolve' | 'reject' | 'report'
const server = (page: Page, what: Speak, ...args: unknown[]) => page.evaluate(([name, given]) => {
  (window as unknown as { __controls: Record<string, (...values: unknown[]) => void> }).__controls[name as string](...given as unknown[])
}, [what, args] as const)

const sizesOf = (page: Page, scope: string) => page.locator(`${scope} input:is([type=checkbox],[type=radio])`)
  .evaluateAll(list => list.map(element => {
    const { width, height } = element.getBoundingClientRect()

    return `${width}x${height}`
  }))

const toasts = (page: Page) => page.locator('[data-sonner-toast]').allInnerTexts()

describe('@owlmeans/web-panel/controls', () => {
  for (const width of WIDTHS) {
    test(`a checkbox is 16px whatever stands beside it, at ${width.name}px`, async () => {
      const { page, close } = await at('/controls', width)
      expect(new Set(await sizesOf(page, '#checks'))).toEqual(new Set(['16x16']))
      expect(new Set(await sizesOf(page, '#form'))).toEqual(new Set(['16x16']))
      if (width.phone) {
        const lines = await page.locator('#checks label').evaluateAll(list => list.map(line => line.getBoundingClientRect().height))
        expect(Math.min(...lines)).toBeGreaterThanOrEqual(44)
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true)
      await shoot(page, `controls-${width.name}`)
      await close()
    }, TIMEOUT)

    test(`a bare checkbox inside the panel is 16px too, its own size winning, at ${width.name}px`, async () => {
      const { page, close } = await at('/controls?bare=1', width)
      const sizes = await sizesOf(page, '#bare-checks')
      expect(new Set(sizes.slice(0, -1))).toEqual(new Set(['16x16']))
      expect(sizes.at(-1)).toBe('24x24')
      await shoot(page, `bare-${width.name}`)
      await close()
    }, TIMEOUT)

    test(`a busy record is held and says a failure in view of its buttons, at ${width.name}px`, async () => {
      const { page, close } = await at('/controls', width)
      await page.locator('#record-open').click()
      await page.locator('#record-name').waitFor()
      expect(new Set(await sizesOf(page, '[data-record-dialog]'))).toEqual(new Set(['16x16']))
      await shoot(page, `record-edit-${width.name}`)
      await page.locator('#record-save').click()
      await page.locator('[data-record-busy]').waitFor()
      const held = page.locator('[data-record-held]')
      expect(await held.evaluate(element => (element as HTMLElement).inert)).toBe(true)
      expect(await page.locator('[data-record-busy]').innerText()).toContain('Saving')
      await server(page, 'report', 40)
      await shoot(page, `record-busy-${width.name}`)
      await page.keyboard.press('Escape')
      expect(await page.locator('[data-record-dialog]').count()).toBe(1)
      await server(page, 'reject')
      const error = page.locator('[data-record-error]')
      await error.waitFor()
      const [strip, footer] = [await error.boundingBox(), await page.locator('[data-slot=dialog-footer]').boundingBox()]
      expect(Math.abs((strip?.y ?? 0) + (strip?.height ?? 0) - (footer?.y ?? -100))).toBeLessThanOrEqual(1)
      expect((strip?.y ?? 0) + (strip?.height ?? 0)).toBeLessThanOrEqual(width.height)
      expect(await toasts(page)).toEqual([])
      await page.waitForFunction(() => document.activeElement?.id === 'record-save')
      await shoot(page, `record-error-${width.name}`)
      await close()
    }, TIMEOUT)
  }

  test('an action holds its form, runs once, and says that it succeeded', async () => {
    const { page, close } = await at('/controls')
    await page.locator('#name').fill('History')
    await page.locator('#save').click()
    await page.locator('[data-form-lock-note]').waitFor()
    expect(await page.locator('[data-form-lock-body]').evaluate(element => (element as HTMLElement).inert)).toBe(true)
    expect(await page.locator('#save').getAttribute('aria-disabled')).toBe('true')
    expect(await page.locator('#save').innerText()).toBe('Saving…')
    expect(await page.locator('#save [data-action-spinner]').count()).toBe(1)
    expect(await page.locator('#save-bar [data-busy-bar=moving]').count()).toBe(1)
    await page.locator('#save').click({ force: true })
    await page.locator('#save-bar').click({ force: true })
    expect(await page.locator('#runs').innerText()).toBe('1')
    await shoot(page, 'form-running')
    await server(page, 'report', 62.4, 'Writing the record…')
    await page.locator('[data-form-lock-note]', { hasText: 'Writing the record…' }).waitFor()
    expect(await page.locator('[data-testid=swap]').getAttribute('aria-valuenow')).toBe('62')
    expect(await page.locator('#save-bar').innerText()).toContain('62%')
    await shoot(page, 'form-progress')
    await server(page, 'resolve', '!')
    await page.locator('[data-sonner-toast]').waitFor()
    expect((await toasts(page)).join()).toContain('Saved History!')
    expect(await page.locator('[data-form-lock]').getAttribute('data-form-lock')).toBe('open')
    expect(await page.locator('#swap-start').count()).toBe(1)
    expect(await page.locator('#name').inputValue()).toBe('History')
    await close()
  }, TIMEOUT)

  test('a failure is said in words, never the error, and the values stay', async () => {
    const { page, close } = await at('/controls')
    await page.locator('#name').fill('Maps')
    await page.locator('#save').click()
    await page.locator('[data-form-lock-note]').waitFor()
    await server(page, 'reject')
    await page.locator('[data-sonner-toast]').waitFor()
    const said = (await toasts(page)).join()
    expect(said).toContain('Could not save the shelf')
    expect(said).not.toContain('SELECT')
    expect(await page.locator('#save-error').innerText()).toBe('Could not save the shelf. Please try again.')
    expect(await page.locator('#name').inputValue()).toBe('Maps')
    await page.locator('#save').click()
    await page.locator('[data-form-lock-note]').waitFor()
    expect(await page.locator('#save-error').count()).toBe(0)
    await close()
  }, TIMEOUT)

  test('the moving bar moves without a keyframe of the app', async () => {
    const { page, close } = await at('/controls')
    await page.locator('#save').click()
    const bar = page.locator('[data-form-lock-note] [data-busy-bar] > span')
    await bar.waitFor()
    const place = () => bar.evaluate(element => getComputedStyle(element).transform)
    const first = await place()
    await page.waitForTimeout(250)
    expect(await place()).not.toBe(first)
    await close()
  }, TIMEOUT)

  for (const width of [WIDTHS[0], WIDTHS[2]]) {
    test(`a record held without words says so once it lasts, and shows a failure told above, at ${width.name}px`, async () => {
      const { page, close } = await at('/controls?bare=1', width)
      await page.locator('#bare-open').click()
      const save = page.locator('#bare-save')
      await save.click()
      await page.locator('[data-record-busy]').waitFor()
      const [pressed, note] = [await save.boundingBox(), page.locator('[data-record-busy-note]')]
      expect(await note.count()).toBe(0)
      await note.waitFor()
      expect(await note.innerText()).toContain('Working')
      expect((await save.boundingBox())?.y).toBe(pressed?.y)
      await shoot(page, `record-bare-busy-${width.name}`)
      await server(page, 'reject')
      await page.locator('#bare-error').waitFor()
      await note.waitFor({ state: 'detached' })
      const [box, body] = [await page.locator('#bare-error').boundingBox(), await page.locator('[data-slot=dialog-body]').boundingBox()]
      expect(box!.y).toBeGreaterThanOrEqual(body!.y)
      expect(box!.y + box!.height).toBeLessThanOrEqual(body!.y + body!.height)
      await close()
    }, TIMEOUT)
  }
})

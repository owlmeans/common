import { afterAll, describe, expect, test } from 'bun:test'
import { browserHelper } from '@owlmeans/test-ui'
import type { Page } from '@owlmeans/test-ui'
import { HARNESS_URL } from './context.js'

const TIMEOUT = 30_000

afterAll(async () => {
  await browserHelper.closeBrowser()
})

const url = (path: string): string => `${HARNESS_URL.replace(/\/$/, '')}${path}`

interface Opened { page: Page, warnings: string[], close: () => Promise<void> }

/** The harness's `/dialog` page in a fresh browser context: a wide mouse screen, or a phone. */
const at = async (path: string, phone = false): Promise<Opened> => {
  const browser = await browserHelper.launchBrowser()
  const context = await browser.newContext(phone
    ? { viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true }
    : { viewport: { width: 1440, height: 900 } })
  const page = await context.newPage()
  const warnings: string[] = []
  page.on('console', message => {
    if (message.type() === 'warning' || message.type() === 'error') {
      warnings.push(message.text())
    }
  })
  await page.goto(url(path), { waitUntil: 'domcontentloaded' })
  await page.locator('#dialog-page').waitFor()

  return { page, warnings, close: () => context.close() }
}

/** Radix returns focus a tick after the content detaches — wait for it, never assert it at once. */
const focusOn = async (page: Page, selector: string): Promise<boolean> => {
  await page.waitForFunction(sel => document.activeElement?.matches(sel) === true, selector)

  return true
}

/**
 * Radix starts listening for an outside pointer only a tick after the content mounts — a click
 * sent at once (a warm harness gets there in a few ms) is never seen. Let the entry animation end.
 */
const settled = async (page: Page, selector: string): Promise<void> => {
  await page.locator(selector).evaluate(async element => {
    await Promise.all(element.getAnimations().map(animation => animation.finished.catch(() => undefined)))
    await new Promise(resolve => { setTimeout(resolve, 0) })
  })
}

const box = async (page: Page, selector: string) => {
  const rect = await page.locator(selector).first().boundingBox()
  if (rect == null) throw new Error(`${selector} has no box`)

  return rect
}

const state = async (page: Page): Promise<Record<string, unknown>> =>
  JSON.parse(await page.locator('#record-state').textContent() ?? '{}') as Record<string, unknown>

const release = (page: Page, value?: unknown) =>
  page.evaluate(v => { (window as unknown as { __dialogRelease: (value?: unknown) => void }).__dialogRelease(v) }, value)

const RECORD = '[data-record-dialog]'
/** The round close button — `DialogClose asChild` puts the same slot on a footer's own buttons. */
const X = '[data-slot="dialog-close"]:has(> .sr-only)'
const CONFIRM = '[data-testid="confirm-dialog"]'

describe('@owlmeans/web-panel/dialog — primitives', () => {
  test('a trigger opens it; Escape, an outside click, the close button and Done close it; focus returns', async () => {
    const { page, close } = await at('/dialog')
    try {
      const content = page.locator('[data-testid="basic-dialog"]')
      const open = async () => { await page.locator('#open-basic').click(); await content.waitFor() }

      await open()
      expect(await content.getAttribute('role')).toBe('dialog')
      expect(await content.getAttribute('data-size')).toBe('md')
      await page.keyboard.press('Escape')
      await content.waitFor({ state: 'detached' })
      expect(await focusOn(page, '#open-basic')).toBe(true)

      await open()
      await settled(page, '[data-testid="basic-dialog"]')
      await page.mouse.click(8, 8)
      await content.waitFor({ state: 'detached' })
      expect(await focusOn(page, '#open-basic')).toBe(true)

      await open()
      await content.locator(X).click()
      await content.waitFor({ state: 'detached' })
      expect(await focusOn(page, '#open-basic')).toBe(true)

      await open()
      await page.locator('#basic-done').click()
      await content.waitFor({ state: 'detached' })
      expect(await focusOn(page, '#open-basic')).toBe(true)
    } finally {
      await close()
    }
  }, TIMEOUT)

  test('the data-slot names are a contract with consumer stylesheets', async () => {
    const { page, close } = await at('/dialog')
    try {
      await page.locator('#open-basic').click()
      await page.locator('[data-testid="basic-dialog"]').waitFor()
      for (const slot of [
        'dialog-overlay', 'dialog-content', 'dialog-header', 'dialog-title', 'dialog-description', 'dialog-body',
        'dialog-footer',
      ]) {
        expect([slot, await page.locator(`[data-slot="${slot}"]`).count()]).toEqual([slot, 1])
      }
      // The round button, and the two footer buttons wrapped in `DialogClose asChild`.
      expect(await page.locator('[data-slot="dialog-close"]').count()).toBe(3)
      expect(await page.locator(X).count()).toBe(1)
      await page.keyboard.press('Escape')

      await page.locator('#open-confirm').click()
      await page.locator(CONFIRM).waitFor()
      for (const slot of ['alert-dialog-overlay', 'alert-dialog-content', 'alert-dialog-header', 'alert-dialog-title', 'alert-dialog-footer']) {
        expect([slot, await page.locator(`[data-slot="${slot}"]`).count()]).toEqual([slot, 1])
      }
    } finally {
      await close()
    }
  }, TIMEOUT)

  test('the close label is translated, follows a language switch, and closeLabel overrides it', async () => {
    const english = await at('/dialog')
    try {
      const { page } = english
      await page.locator('#open-basic').click()
      expect(await page.locator(`${X} .sr-only`).textContent()).toBe('Close')
      await page.keyboard.press('Escape')

      await page.locator('#open-custom-close').click()
      expect(await page.locator(`[data-testid="custom-close-dialog"] ${X} .sr-only`).textContent()).toBe('Dismiss')
      await page.keyboard.press('Escape')

      await page.locator('#lng-de').click()
      await page.waitForFunction(() => document.querySelector('#language')?.textContent === 'de')
      await page.locator('#open-basic').click()
      expect(await page.locator(`${X} .sr-only`).textContent()).toBe('Schließen')
    } finally {
      await english.close()
    }

    const polish = await at('/dialog?lng=pl')
    try {
      const { page } = polish
      await page.locator('#open-basic').click()
      expect(await page.locator(`${X} .sr-only`).textContent()).toBe('Zamknij')
      await page.keyboard.press('Escape')
      await page.locator('#open-confirm').click()
      expect(await page.locator('[data-testid="confirm-cancel"]').textContent()).toBe('Anuluj')
    } finally {
      await polish.close()
    }
  }, TIMEOUT)

  test('each size sets the width from 640px up; below it every size is the window less 1rem a side', async () => {
    const widths = { sm: 448, md: 512, lg: 672, xl: 896, '2xl': 1024, full: 1440 - 64 }
    const wide = await at('/dialog')
    try {
      const { page } = wide
      for (const [size, width] of Object.entries(widths)) {
        await page.locator(`#open-size-${size}`).click()
        const content = page.locator('[data-testid="size-dialog"]')
        await content.waitFor()
        expect(await content.getAttribute('data-size')).toBe(size)
        const rect = await box(page, '[data-testid="size-dialog"]')
        expect([size, Math.round(rect.width)]).toEqual([size, width])
        expect([size, Math.round(rect.x + rect.width / 2)]).toEqual([size, 720])
        if (size === 'full') {
          expect(Math.round(rect.height)).toBe(900 - 64)
        }
        await page.keyboard.press('Escape')
        await content.waitFor({ state: 'detached' })
      }
    } finally {
      await wide.close()
    }

    const phone = await at('/dialog', true)
    try {
      const { page } = phone
      for (const size of Object.keys(widths)) {
        await page.locator(`#open-size-${size}`).click()
        await page.locator('[data-testid="size-dialog"]').waitFor()
        const rect = await box(page, '[data-testid="size-dialog"]')
        expect([size, Math.round(rect.width)]).toEqual([size, 375 - 32])
        await page.keyboard.press('Escape')
        await page.locator('[data-testid="size-dialog"]').waitFor({ state: 'detached' })
      }
    } finally {
      await phone.close()
    }
  }, TIMEOUT * 2)

  test('the close button is a 32px target with a mouse and 44px on a phone, its centre 28px in', async () => {
    const wide = await at('/dialog')
    try {
      const { page } = wide
      await page.locator('#open-basic').click()
      const content = await box(page, '[data-testid="basic-dialog"]')
      const button = await box(page, X)
      expect([Math.round(button.width), Math.round(button.height)]).toEqual([32, 32])
      // 28px from the padding edge — inside the content's 1px border.
      expect(Math.round(content.x + content.width - (button.x + button.width / 2))).toBe(29)
      expect(Math.round(button.y + button.height / 2 - content.y)).toBe(29)
      const footer = await page.locator('[data-slot="dialog-footer"] button').evaluateAll(
        buttons => buttons.map(button => Math.round(button.getBoundingClientRect().height))
      )
      expect(footer).toEqual([36, 36])
    } finally {
      await wide.close()
    }

    const phone = await at('/dialog', true)
    try {
      const { page } = phone
      await page.locator('#open-basic').click()
      const content = await box(page, '[data-testid="basic-dialog"]')
      const button = await box(page, X)
      expect([Math.round(button.width), Math.round(button.height)]).toEqual([44, 44])
      // 28px from the padding edge — inside the content's 1px border.
      expect(Math.round(content.x + content.width - (button.x + button.width / 2))).toBe(29)
      expect(Math.round(button.y + button.height / 2 - content.y)).toBe(29)
      const footer = await page.locator('[data-slot="dialog-footer"] button').evaluateAll(
        buttons => buttons.map(button => Math.round(button.getBoundingClientRect().height))
      )
      expect(footer.every(height => height >= 44)).toBe(true)
      await page.keyboard.press('Escape')

      await page.locator('#open-confirm').click()
      const confirm = await page.locator(`${CONFIRM} button`).evaluateAll(
        buttons => buttons.map(button => Math.round(button.getBoundingClientRect().height))
      )
      expect(confirm.every(height => height >= 44)).toBe(true)
    } finally {
      await phone.close()
    }
  }, TIMEOUT)

  test('renders with no PanelApp and no i18n instance: English strings, nothing thrown', async () => {
    const { page, close } = await at('/dialog?bare=1')
    try {
      await page.locator('#open-basic').click()
      expect(await page.locator(`${X} .sr-only`).textContent()).toBe('Close')
      await page.keyboard.press('Escape')
      await page.locator('[data-open="r1"]').click()
      await page.locator(RECORD).waitFor()
      await page.keyboard.press('Escape')
      await page.locator('#open-confirm').click()
      expect(await page.locator('[data-testid="confirm-cancel"]').textContent()).toBe('Cancel')
    } finally {
      await close()
    }
  }, TIMEOUT)
})

describe('@owlmeans/web-panel/dialog — RecordDialog and useRecordDialog', () => {
  test('a full-screen sheet at 375px: no rounding, the whole viewport, header and footer pinned', async () => {
    const { page, close } = await at('/dialog?long=1', true)
    try {
      await page.locator('[data-open="r1"]').click()
      await page.locator(RECORD).waitFor()
      const rect = await box(page, RECORD)
      expect([rect.x, rect.y, rect.width, rect.height].map(Math.round)).toEqual([0, 0, 375, 812])
      expect(await page.locator(RECORD).evaluate(element => getComputedStyle(element).borderTopLeftRadius)).toBe('0px')

      const body = page.locator(`${RECORD} [data-slot="dialog-body"]`)
      expect(await body.evaluate(element => element.scrollHeight > element.clientHeight)).toBe(true)
      await body.evaluate(element => { element.scrollTop = element.scrollHeight })
      const header = await box(page, `${RECORD} [data-slot="dialog-header"]`)
      const footer = await box(page, `${RECORD} [data-slot="dialog-footer"]`)
      expect(Math.round(header.y)).toBe(0)
      expect(Math.round(footer.y + footer.height)).toBe(812)
      expect(await page.locator('#record-edit').isVisible()).toBe(true)
    } finally {
      await close()
    }
  }, TIMEOUT)

  test('centred at 1440 with its size\'s width and a height cap; the body scrolls, not the page', async () => {
    const { page, close } = await at('/dialog?long=1')
    try {
      await page.locator('[data-open="r1"]').click()
      await page.locator(RECORD).waitFor()
      const rect = await box(page, RECORD)
      expect(await page.locator(RECORD).getAttribute('data-size')).toBe('lg')
      expect(Math.round(rect.width)).toBe(672)
      expect(Math.round(rect.x)).toBe((1440 - 672) / 2)
      expect(rect.height).toBeLessThanOrEqual(900 - 64 + 1)
      expect(Math.round(rect.y + rect.height / 2)).toBe(450)
      expect(await page.locator(RECORD).evaluate(element => getComputedStyle(element).borderTopLeftRadius)).not.toBe('0px')
      const footer = await box(page, `${RECORD} [data-slot="dialog-footer"]`)
      expect(footer.y + footer.height).toBeLessThanOrEqual(rect.y + rect.height + 1)
      expect(await page.locator(`${RECORD} [data-slot="dialog-body"]`).evaluate(
        element => element.scrollHeight > element.clientHeight
      )).toBe(true)
    } finally {
      await close()
    }
  }, TIMEOUT)

  test('view → edit → save → view, cancel back to view, create → save → view, close forgets the record', async () => {
    const { page, close } = await at('/dialog')
    try {
      const content = page.locator(RECORD)
      await page.locator('[data-open="r1"]').click()
      await content.waitFor()
      expect(await state(page)).toEqual({ open: true, id: 'r1', mode: 'view' })
      expect(await content.getAttribute('data-mode')).toBe('view')
      expect(await content.getAttribute('data-testid')).toBe('record-dialog')
      expect(await page.locator('[data-slot="dialog-title"]').textContent()).toBe('Fiction')
      expect(await page.locator('#shelf-books').isVisible()).toBe(true)

      await page.locator('#record-edit').click()
      expect(await content.getAttribute('data-mode')).toBe('edit')
      expect(await state(page)).toEqual({ open: true, id: 'r1', mode: 'edit' })
      await page.locator('#shelf-name').fill('Fiction and poetry')
      await page.locator('#record-save').click()
      await page.waitForFunction(() => document.querySelector('[data-record-dialog]')?.getAttribute('data-mode') === 'view')
      expect(await page.locator('[data-field="name"]').textContent()).toBe('Fiction and poetry')
      expect(await page.locator('[data-row-name="r1"]').textContent()).toBe('Fiction and poetry')
      expect(await state(page)).toEqual({ open: true, id: 'r1', mode: 'view' })

      await page.locator('#record-edit').click()
      await page.locator('#shelf-name').fill('Discarded')
      await page.locator('#record-cancel').click()
      expect(await content.getAttribute('data-mode')).toBe('view')
      expect(await page.locator('[data-field="name"]').textContent()).toBe('Fiction and poetry')

      await page.keyboard.press('Escape')
      await content.waitFor({ state: 'detached' })
      expect(await state(page)).toEqual({ open: false, mode: 'view' })
      // No Trigger, yet focus goes back to the row's button that opened it.
      expect(await focusOn(page, '[data-open="r1"]')).toBe(true)

      await page.locator('#record-new').click()
      await content.waitFor()
      expect(await content.getAttribute('data-mode')).toBe('create')
      expect(await state(page)).toEqual({ open: true, mode: 'create' })
      await page.locator('#shelf-name').fill('Poetry')
      await page.locator('#record-save').click()
      await page.waitForFunction(() => document.querySelector('[data-record-dialog]')?.getAttribute('data-mode') === 'view')
      expect(await state(page)).toEqual({ open: true, id: 'r4', mode: 'view' })
      expect(await page.locator('[data-row-name="r4"]').textContent()).toBe('Poetry')
      await page.keyboard.press('Escape')
      await content.waitFor({ state: 'detached' })

      await page.locator('#record-new').click()
      await page.locator('#record-cancel').click()
      await content.waitFor({ state: 'detached' })
      expect(await state(page)).toEqual({ open: false, mode: 'create' })
    } finally {
      await close()
    }
  }, TIMEOUT)

  test('Edit opens the form when Save is the form\'s own submit button: the press never sends the form', async () => {
    const { page, close } = await at('/dialog?form=1')
    try {
      const content = page.locator(RECORD)
      await page.locator('[data-open="r1"]').click()
      await content.waitFor()
      await page.locator('#record-edit').click()
      await page.locator('#shelf-name').waitFor()
      expect(await content.getAttribute('data-mode')).toBe('edit')
      expect(await page.locator('#record-saves').textContent()).toBe('0')
      expect(await state(page)).toEqual({ open: true, id: 'r1', mode: 'edit' })

      await page.locator('#shelf-name').fill('Fiction and poetry')
      await page.locator('#record-save').click()
      await page.waitForFunction(() => document.querySelector('[data-record-dialog]')?.getAttribute('data-mode') === 'view')
      expect(await page.locator('#record-saves').textContent()).toBe('1')
      expect(await page.locator('[data-row-name="r1"]').textContent()).toBe('Fiction and poetry')
    } finally {
      await close()
    }
  }, TIMEOUT)

  test('busy blocks Escape, an outside click and the close button until the save ends', async () => {
    const { page, close } = await at('/dialog?slow=1')
    try {
      const content = page.locator(RECORD)
      await page.locator('[data-open="r2"]').click()
      await content.waitFor()
      await page.locator('#record-edit').click()
      await page.locator('#record-save').click()
      await page.waitForFunction(() => document.querySelector('[data-record-dialog]')?.getAttribute('aria-busy') === 'true')

      await page.keyboard.press('Escape')
      await page.mouse.click(8, 8)
      await content.locator(X).click()
      await page.waitForTimeout(150)
      expect(await content.isVisible()).toBe(true)
      expect(await content.getAttribute('data-mode')).toBe('edit')

      await release(page)
      await page.waitForFunction(() => document.querySelector('[data-record-dialog]')?.getAttribute('data-mode') === 'view')
      expect(await content.getAttribute('aria-busy')).toBeNull()
      await page.keyboard.press('Escape')
      await content.waitFor({ state: 'detached' })
    } finally {
      await close()
    }
  }, TIMEOUT)

  test('the title stays clear of the close button, on a phone and on a wide screen', async () => {
    for (const phone of [true, false]) {
      const { page, close } = await at('/dialog?long=title', phone)
      try {
        await page.locator('[data-open="r3"]').click()
        await page.locator(RECORD).waitFor()
        const title = await box(page, `${RECORD} [data-slot="dialog-title"]`)
        const button = await box(page, `${RECORD} ${X}`)
        expect([phone, title.x + title.width <= button.x]).toEqual([phone, true])
      } finally {
        await close()
      }
    }
  }, TIMEOUT)

  test('Delete stacks a ConfirmDialog over it: Escape closes only the confirmation, Delete removes the row', async () => {
    const { page, close } = await at('/dialog')
    try {
      const confirm = page.locator('[data-testid="record-delete-confirm"]')
      await page.locator('[data-open="r2"]').click()
      await page.locator(RECORD).waitFor()
      await page.locator('#record-delete').click()
      await confirm.waitFor()
      expect(await confirm.getAttribute('role')).toBe('alertdialog')
      await page.keyboard.press('Escape')
      await confirm.waitFor({ state: 'detached' })
      expect(await page.locator(RECORD).isVisible()).toBe(true)
      expect(await focusOn(page, '#record-delete')).toBe(true)

      await page.locator('#record-delete').click()
      await confirm.locator('[data-testid="confirm-submit"]').click()
      await confirm.waitFor({ state: 'detached' })
      await page.locator(RECORD).waitFor({ state: 'detached' })
      expect(await page.locator('[data-row-name="r2"]').count()).toBe(0)
      expect(await state(page)).toEqual({ open: false, mode: 'view' })
    } finally {
      await close()
    }
  }, TIMEOUT)

  test('no Radix accessibility warning: a missing description is declared, not left out', async () => {
    const { page, warnings, close } = await at('/dialog')
    try {
      await page.locator('[data-open="r1"]').click()
      await page.locator('#record-edit').click()
      await page.keyboard.press('Escape')
      await page.locator('#record-new').click()
      await page.locator(RECORD).waitFor()
      await page.keyboard.press('Escape')
      await page.locator('#open-confirm').click()
      await page.locator(CONFIRM).waitFor()
      await page.waitForTimeout(200)
      expect(warnings.filter(text => /Description|aria-describedby|DialogTitle/.test(text))).toEqual([])
    } finally {
      await close()
    }
  }, TIMEOUT)
})

describe('@owlmeans/web-panel/dialog — ConfirmDialog', () => {
  test('success closes it; false and a throw keep it open; busy blocks a second press and every dismissal', async () => {
    const { page, close } = await at('/dialog?slow=1')
    try {
      const content = page.locator(CONFIRM)
      const submit = content.locator('[data-testid="confirm-submit"]')
      const calls = async (count: number) =>
        page.waitForFunction(n => document.querySelector('#confirm-calls')?.textContent === String(n), count)

      await page.locator('#open-confirm').click()
      await content.waitFor()
      expect(await content.getAttribute('role')).toBe('alertdialog')
      expect(await focusOn(page, '[data-testid="confirm-cancel"]')).toBe(true)
      await page.mouse.click(8, 8)
      expect(await content.isVisible()).toBe(true)
      await submit.click()
      await content.waitFor({ state: 'detached' })
      await calls(1)
      expect(await focusOn(page, '#open-confirm')).toBe(true)

      await page.locator('#confirm-mode-false').click()
      await page.locator('#open-confirm').click()
      await submit.click()
      await calls(2)
      await page.waitForTimeout(100)
      expect(await content.isVisible()).toBe(true)
      await content.locator('[data-testid="confirm-cancel"]').click()
      await content.waitFor({ state: 'detached' })

      await page.locator('#confirm-mode-throw').click()
      await page.locator('#open-confirm').click()
      await submit.click()
      await calls(3)
      await page.waitForFunction(() => document.querySelector('[data-testid="confirm-submit"]')?.getAttribute('aria-busy') === 'false')
      expect(await content.isVisible()).toBe(true)
      await page.keyboard.press('Escape')
      await content.waitFor({ state: 'detached' })

      await page.locator('#confirm-mode-slow').click()
      await page.locator('#open-confirm').click()
      await submit.click()
      await calls(4)
      expect(await submit.getAttribute('aria-busy')).toBe('true')
      expect(await submit.isDisabled()).toBe(false)
      expect(await content.locator('[data-testid="confirm-cancel"]').isDisabled()).toBe(true)
      await submit.click()
      await page.keyboard.press('Escape')
      await page.waitForTimeout(100)
      expect(await content.isVisible()).toBe(true)
      expect(await page.locator('#confirm-calls').textContent()).toBe('4')
      await release(page, true)
      await content.waitFor({ state: 'detached' })
    } finally {
      await close()
    }
  }, TIMEOUT)
})

describe('@owlmeans/web-panel/dialog — ModalHost', () => {
  test('a request resolves with the body\'s response; Escape and Cancel resolve it with null', async () => {
    const { page, close } = await at('/dialog')
    try {
      const body = page.locator('[data-testid="modal-body"]')
      const result = async (text: string) =>
        page.waitForFunction(t => document.querySelector('#modal-result')?.textContent === t, text)

      await page.locator('#modal-request').click()
      await body.waitFor()
      expect(await body.getAttribute('role')).toBe('dialog')
      expect(await body.getAttribute('data-size')).toBe('sm')
      await page.locator('#modal-pick-a').click()
      await body.waitFor({ state: 'detached' })
      await result('"A"')
      expect(await focusOn(page, '#modal-request')).toBe(true)

      await page.locator('#modal-request').click()
      await body.waitFor()
      await result('pending')
      await page.keyboard.press('Escape')
      await body.waitFor({ state: 'detached' })
      await result('null')

      await page.locator('#modal-request').click()
      await body.waitFor()
      await page.locator('#modal-cancel').click()
      await body.waitFor({ state: 'detached' })
      await result('null')

      await page.locator('#modal-request').click()
      await body.waitFor()
      await page.locator('#modal-pick-a').click()
      await result('"A"')
    } finally {
      await close()
    }
  }, TIMEOUT)

  test('a request made from a body opens over it; answering it brings the lower body back, state intact', async () => {
    const { page, close } = await at('/dialog')
    try {
      const lower = page.locator('[data-testid="modal-lower-body"]')
      const upper = page.locator('[data-testid="modal-upper-body"]')
      const text = async (selector: string, value: string) =>
        page.waitForFunction(([sel, t]) => document.querySelector(sel!)?.textContent === t, [selector, value])

      await page.locator('#modal-stack').click()
      await lower.waitFor()
      await page.locator('#modal-ask').click()
      await upper.waitFor()
      expect(await lower.count()).toBe(1)
      await page.locator('#modal-upper-pick-b').click()
      await upper.waitFor({ state: 'detached' })
      await text('#modal-another', '"B"')
      expect(await lower.isVisible()).toBe(true)
      expect(await focusOn(page, '#modal-ask')).toBe(true)
      await text('#modal-result', 'pending')

      // Escape answers only the dialog in front.
      await page.locator('#modal-ask').click()
      await upper.waitFor()
      await page.keyboard.press('Escape')
      await upper.waitFor({ state: 'detached' })
      await text('#modal-another', 'null')
      expect(await lower.isVisible()).toBe(true)
      await text('#modal-result', 'pending')

      await page.locator('#modal-lower-pick-a').click()
      await lower.waitFor({ state: 'detached' })
      await text('#modal-result', '"A"')
      expect(await focusOn(page, '#modal-stack')).toBe(true)
    } finally {
      await close()
    }
  }, TIMEOUT)
})

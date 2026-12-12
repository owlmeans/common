import { afterAll, describe, expect, test } from 'bun:test'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { browserHelper } from '@owlmeans/test-ui'
import type { Page } from '@owlmeans/test-ui'
import { HARNESS_URL } from './context.js'

/**
 * Visual review material, not an assertion suite: every dialog scenario at 375, 768 and 1440,
 * light and (for the main ones) dark, written as PNGs for a person to look at. Runs only when
 * `DIALOG_SHOTS_DIR` names the directory to write to —
 * `DIALOG_SHOTS_DIR=/tmp/shots bun test tests/dialog-shots.spec.ts`.
 */
const dir = process.env.DIALOG_SHOTS_DIR
const TIMEOUT = 240_000

afterAll(async () => {
  await browserHelper.closeBrowser()
})

interface Shot {
  name: string
  path: string
  /** Also shot with `.dark` on the document element. */
  dark?: boolean
  act: (page: Page) => Promise<void>
}

interface Width { name: string, width: number, height: number, phone: boolean }

const WIDTHS: Width[] = [
  { name: '375', width: 375, height: 812, phone: true },
  { name: '768', width: 768, height: 1024, phone: true },
  { name: '1440', width: 1440, height: 900, phone: false },
]

const settle = (page: Page) => page.waitForTimeout(250)

const openRecord = (id: string) => async (page: Page): Promise<void> => {
  await page.locator(`[data-open="${id}"]`).click()
  await page.locator('[data-record-dialog]').waitFor()
  await settle(page)
}

const shots: Shot[] = [
  {
    name: 'basic', path: '/dialog', dark: true, act: async page => {
      await page.locator('#open-basic').click()
      await page.locator('[data-testid="basic-dialog"]').waitFor()
      await settle(page)
    },
  },
  { name: 'record-view', path: '/dialog', dark: true, act: openRecord('r1') },
  {
    name: 'record-view-long-top', path: '/dialog?long=1', act: openRecord('r1'),
  },
  {
    name: 'record-view-long-scrolled', path: '/dialog?long=1', act: async page => {
      await openRecord('r1')(page)
      await page.locator('[data-record-dialog] [data-slot="dialog-body"]').evaluate(element => { element.scrollTop = element.scrollHeight })
      await settle(page)
    },
  },
  { name: 'record-long-title', path: '/dialog?long=title', act: openRecord('r3') },
  {
    name: 'record-edit', path: '/dialog', dark: true, act: async page => {
      await openRecord('r2')(page)
      await page.locator('#record-edit').click()
      await page.locator('#shelf-name').focus()
      await settle(page)
    },
  },
  {
    name: 'record-create', path: '/dialog', act: async page => {
      await page.locator('#record-new').click()
      await page.locator('[data-record-dialog]').waitFor()
      await settle(page)
    },
  },
  {
    name: 'record-saving', path: '/dialog?slow=1', act: async page => {
      await openRecord('r2')(page)
      await page.locator('#record-edit').click()
      await page.locator('#record-save').click()
      await settle(page)
    },
  },
  {
    name: 'confirm-over-record', path: '/dialog', dark: true, act: async page => {
      await openRecord('r2')(page)
      await page.locator('#record-delete').click()
      await page.locator('[data-testid="record-delete-confirm"]').waitFor()
      await settle(page)
    },
  },
  {
    name: 'confirm-busy', path: '/dialog?slow=1', act: async page => {
      await page.locator('#confirm-mode-slow').click()
      await page.locator('#open-confirm').click()
      await page.locator('[data-testid="confirm-submit"]').click()
      await settle(page)
    },
  },
  {
    name: 'size-sm', path: '/dialog', act: async page => {
      await page.locator('#open-size-sm').click()
      await page.locator('[data-testid="size-dialog"]').waitFor()
      await settle(page)
    },
  },
  {
    name: 'size-full', path: '/dialog', act: async page => {
      await page.locator('#open-size-full').click()
      await page.locator('[data-testid="size-dialog"]').waitFor()
      await settle(page)
    },
  },
  {
    name: 'modal-body', path: '/dialog', act: async page => {
      await page.locator('#modal-request').click()
      await page.locator('[data-testid="modal-body"]').waitFor()
      await settle(page)
    },
  },
]

describe.skipIf(dir == null)('@owlmeans/web-panel/dialog — screenshots', () => {
  test('every scenario', async () => {
    const out = dir ?? ''
    mkdirSync(out, { recursive: true })
    const browser = await browserHelper.launchBrowser()
    let written = 0
    for (const shot of shots) {
      for (const width of WIDTHS) {
        for (const dark of shot.dark === true ? [false, true] : [false]) {
          const context = await browser.newContext({
            viewport: { width: width.width, height: width.height },
            ...(width.phone ? { deviceScaleFactor: 2, hasTouch: true, isMobile: true } : {}),
          })
          const page = await context.newPage()
          try {
            const path = dark ? `${shot.path}${shot.path.includes('?') ? '&' : '?'}dark=1` : shot.path
            await page.goto(`${HARNESS_URL.replace(/\/$/, '')}${path}`, { waitUntil: 'domcontentloaded' })
            await page.locator('#dialog-page').waitFor()
            await shot.act(page)
            await page.screenshot({ path: join(out, `${shot.name}-${width.name}${dark ? '-dark' : ''}.png`) })
            written++
          } finally {
            await context.close()
          }
        }
      }
    }
    expect(written).toBeGreaterThan(0)
  }, TIMEOUT)
})

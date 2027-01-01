import { afterAll, describe, expect, test } from 'bun:test'
import { mkdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { browserHelper } from '@owlmeans/test-ui'
import type { Page } from '@owlmeans/test-ui'
import { HARNESS_URL } from './context.js'

const TIMEOUT = 60_000
/** `DND_SHOTS_DIR=<dir>` also writes what a person looks at. */
const SHOTS = process.env.DND_SHOTS_DIR

afterAll(async () => { await browserHelper.closeBrowser() })

const WIDE = { name: '1280', width: 1280, height: 900, phone: false }
const PHONE = { name: '375', width: 375, height: 812, phone: true }
const WIDTHS = [WIDE, { name: '768', width: 768, height: 1024, phone: true }, PHONE]

const at = async (path: string, width = WIDE): Promise<{ page: Page, close: () => Promise<void> }> => {
  const browser = await browserHelper.launchBrowser()
  const context = await browser.newContext({
    viewport: { width: width.width, height: width.height }, ...(width.phone ? { hasTouch: true, isMobile: true } : {}),
  })
  const page = await context.newPage()
  await page.goto(`${HARNESS_URL.replace(/\/$/, '')}${path}`, { waitUntil: 'domcontentloaded' })
  await page.getByRole('list', { name: 'Applied' }).waitFor()

  return { page, close: () => context.close() }
}

const shoot = async (page: Page, name: string): Promise<void> => {
  if (SHOTS != null) {
    mkdirSync(SHOTS, { recursive: true })
    await page.waitForTimeout(150)
    await page.screenshot({ path: join(SHOTS, `${name}.png`) })
  }
}

const list = (page: Page, name: string) => page.getByRole('list', { name, exact: true })
const card = (page: Page, title: string) => page.getByRole('listitem').filter({ hasText: title })
const moveButton = (page: Page, title: string) => page.getByRole('button', { name: `Move ${title}`, exact: true })
const titles = async (page: Page, name: string): Promise<string[]> =>
  (await list(page, name).getByRole('listitem').allInnerTexts()).map(text => text.trim())
const log = async (page: Page): Promise<string[]> =>
  (await page.locator('#dnd-log').innerText()).split('\n').filter(line => line !== '')
const answer = (page: Page, value: boolean) => page.evaluate(given => {
  (window as unknown as { __dnd: { answer: (value: boolean) => void } }).__dnd.answer(given)
}, value)

/** Carry an item to a point of the window and hold it there. */
const carry = async (page: Page, title: string, to: { x: number, y: number }): Promise<void> => {
  const box = (await card(page, title).boundingBox())!
  await page.mouse.move(box.x + 20, box.y + box.height - 6)
  await page.mouse.down()
  await page.mouse.move(to.x, to.y, { steps: 6 })
}
const middleOf = async (page: Page, name: string) => {
  const box = (await list(page, name).boundingBox())!

  return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
}

describe('@owlmeans/web-panel/dnd', () => {
  test('a card is dragged to another list, in one jump as well, and its place shown on the way', async () => {
    const { page, close } = await at('/dnd')
    await carry(page, 'Backend developer', await middleOf(page, 'Applied'))
    expect(await page.locator('[data-drop-over]').getAttribute('data-drop-list')).toBe('applied')
    expect(await page.locator('[data-drag-ghost]').count()).toBe(1)
    // An offer comes after an application alone: that list says it takes no saved position.
    expect(await page.locator('[data-drop-refused]').getAttribute('data-drop-list')).toBe('offer')
    await shoot(page, 'dragging-1280')
    await page.mouse.up()
    expect(await titles(page, 'Applied')).toEqual(['Tester', 'Backend developer'])
    expect(await page.locator('[data-drag-ghost], [data-drop-over], [data-dragging]').count()).toBe(0)

    await card(page, 'Backend developer').dragTo(list(page, 'Offer'))
    expect(await titles(page, 'Offer')).toEqual(['Backend developer'])
    // Let go where it started, outside every list, or on a list that does not take it: nothing moves, nothing is pressed.
    await card(page, 'Tester').dragTo(list(page, 'Applied'), { targetPosition: { x: 100, y: 40 } })
    await carry(page, 'Tester', { x: 640, y: 880 })
    await page.mouse.up()
    await card(page, 'Data analyst').dragTo(list(page, 'Offer'))
    expect(await log(page)).toEqual(['p1 saved>applied @1', 'p1 applied>offer @0'])
    await close()
  }, TIMEOUT)

  test('a press stays a press: the card opens, a field is typed into, the text beside it is no trap', async () => {
    const { page, close } = await at('/dnd')
    await page.getByRole('button', { name: 'Backend developer', exact: true }).click()
    await page.getByLabel('Note').fill('call back')
    const field = (await page.getByLabel('Note').boundingBox())!
    await page.mouse.move(field.x + 10, field.y + 10)
    await page.mouse.down()
    const applied = await middleOf(page, 'Applied')
    await page.mouse.move(applied.x, applied.y, { steps: 4 })
    await page.mouse.up()
    // A drag begun on the card's own button carries the card and does not open it.
    await page.getByRole('button', { name: 'Tester', exact: true }).dragTo(list(page, 'Offer'))
    expect(await log(page)).toEqual(['open p1', 'p4 applied>offer @0'])
    await close()
  }, TIMEOUT)

  test('the Move button moves without dragging, by mouse and by keyboard, and the focus goes along', async () => {
    const { page, close } = await at('/dnd')
    await moveButton(page, 'Backend developer').click()
    expect(await page.getByRole('menuitem').allInnerTexts()).toEqual(['Applied'])
    await shoot(page, 'menu-1280')
    await page.getByRole('menuitem', { name: 'Applied' }).click()
    expect(await titles(page, 'Applied')).toEqual(['Tester', 'Backend developer'])
    await page.waitForFunction(() => document.activeElement?.getAttribute('aria-label') === 'Move Backend developer')

    await page.keyboard.press('Enter')
    await page.getByRole('menuitem', { name: 'Saved' }).waitFor()
    await page.keyboard.press('ArrowDown')
    await page.keyboard.press('Enter')
    expect(await titles(page, 'Offer')).toEqual(['Backend developer'])
    await page.waitForFunction(() => document.activeElement?.closest('[data-drop-list]')?.getAttribute('data-drop-list') === 'offer')
    expect(await log(page)).toEqual(['p1 saved>applied @1', 'p1 applied>offer @0'])

    // Escape closes the menu and nothing moves.
    await page.keyboard.press('Enter')
    await page.getByRole('menuitem', { name: 'Saved' }).waitFor()
    await page.keyboard.press('Escape')
    expect(await page.getByRole('menuitem').count()).toBe(0)
    expect(await log(page)).toHaveLength(2)
    await close()
  }, TIMEOUT)

  test('an order of the person\'s own: the place between two cards, up and down from the menu', async () => {
    const { page, close } = await at('/dnd?reorder=1')
    const second = (await card(page, 'Data analyst').boundingBox())!
    await carry(page, 'Tester', { x: second.x + 60, y: second.y + 6 })
    expect(await page.locator('[data-drop-line="before"]').count()).toBe(1)
    await shoot(page, 'reorder-1280')
    await page.mouse.up()
    expect((await log(page)).at(-1)).toBe('p4 applied>saved @1')

    await moveButton(page, 'Tester').click()
    expect(await page.getByRole('menuitem').allInnerTexts()).toEqual(['Up', 'Down', 'Applied'])
    await page.getByRole('menuitem', { name: 'Down' }).click()
    expect((await log(page)).at(-1)).toBe('p4 saved>saved @2')
    expect((await titles(page, 'Saved')).slice(0, 3)).toEqual(['Backend developer', 'Data analyst', 'Tester'])
    await page.waitForFunction(() => document.activeElement?.getAttribute('aria-label') === 'Move Tester')

    const last = (await card(page, 'Principal engineer').boundingBox())!
    await carry(page, 'Backend developer', { x: last.x + 60, y: last.y + last.height - 4 })
    expect(await page.locator('[data-drop-line="after"]').count()).toBe(1)
    await page.mouse.up()
    expect((await log(page)).at(-1)).toBe('p1 saved>saved @3')
    // Let go where it stands: no move.
    const own = (await card(page, 'Backend developer').boundingBox())!
    await carry(page, 'Backend developer', { x: own.x + 60, y: own.y + own.height - 2 })
    await page.mouse.up()
    expect(await log(page)).toHaveLength(3)
    await close()
  }, TIMEOUT)

  test('cards side by side take the place left or right of one another', async () => {
    const { page, close } = await at('/dnd?reorder=1&row=1')
    const second = (await card(page, 'Data analyst').boundingBox())!
    await carry(page, 'Tester', { x: second.x + 10, y: second.y + second.height - 8 })
    await shoot(page, 'row-1280')
    await page.mouse.up()
    expect((await log(page)).at(-1)).toBe('p4 applied>saved @1')
    await close()
  }, TIMEOUT)

  test('Escape puts a carried card back, in a dialog too, which stays open', async () => {
    const { page, close } = await at('/dnd?dialog=1')
    await carry(page, 'Backend developer', await middleOf(page, 'Applied'))
    await shoot(page, 'dialog-1280')
    await page.keyboard.press('Escape')
    expect(await page.locator('[data-drag-ghost]').count()).toBe(0)
    await page.mouse.up()
    expect(await page.getByRole('dialog', { name: 'Board' }).count()).toBe(1)
    expect(await log(page)).toEqual([])
    await moveButton(page, 'Backend developer').click()
    await page.getByRole('menuitem', { name: 'Applied' }).click()
    expect(await titles(page, 'Applied')).toEqual(['Tester', 'Backend developer'])
    expect(await page.getByRole('dialog', { name: 'Board' }).count()).toBe(1)
    await close()
  }, TIMEOUT)

  test('a carry given up opens nothing when the button is let go over the card, and the next press does', async () => {
    const { page, close } = await at('/dnd')
    const title = page.getByRole('button', { name: 'Backend developer', exact: true })
    const box = (await title.boundingBox())!
    await page.mouse.move(box.x + 8, box.y + 8)
    await page.mouse.down()
    await page.mouse.move(box.x + 60, box.y + 60, { steps: 4 })
    await page.keyboard.press('Escape')
    await page.waitForTimeout(100)
    await page.mouse.move(box.x + 8, box.y + 8)
    await page.mouse.up()
    expect(await log(page)).toEqual([])
    await title.click()
    expect(await log(page)).toEqual(['open p1'])
    await close()
  }, TIMEOUT)

  test('a move the server still works on marks its card; the next move waits its turn; a refused one leaves the card', async () => {
    const { page, close } = await at('/dnd?wait=1')
    await card(page, 'Backend developer').dragTo(list(page, 'Applied'))
    await page.locator('[data-moving]').waitFor()
    expect(await moveButton(page, 'Backend developer').getAttribute('aria-disabled')).toBe('true')
    await shoot(page, 'moving-1280')
    await card(page, 'Data analyst').dragTo(list(page, 'Applied'), { sourcePosition: { x: 20, y: 16 } })
    expect(await log(page)).toEqual(['p1 saved>applied @1'])
    await answer(page, true)
    await page.waitForFunction(() => document.querySelector('#dnd-log')?.textContent?.includes('p2') === true)
    expect(await titles(page, 'Applied')).toEqual(['Tester', 'Backend developer'])
    await answer(page, false)
    await page.locator('[data-moving]').waitFor({ state: 'detached' })
    expect(await titles(page, 'Saved')).toHaveLength(2)
    await close()
  }, TIMEOUT)

  test('nothing moves where moving is off, and every card still opens', async () => {
    const { page, close } = await at('/dnd?off=1')
    expect(await page.getByRole('button', { name: /^Move/ }).count()).toBe(0)
    await card(page, 'Backend developer').dragTo(list(page, 'Applied'), { sourcePosition: { x: 4, y: 4 } })
    await page.getByRole('button', { name: 'Tester', exact: true }).click()
    expect(await log(page)).toEqual(['open p4'])
    await close()
  }, TIMEOUT)

  test('a finger scrolls from the card and carries it by the Move button, the page moving along at its edge', async () => {
    const { page, close } = await at('/dnd', PHONE)
    const handle = (await moveButton(page, 'Backend developer').boundingBox())!
    expect(Math.min(handle.width, handle.height)).toBeGreaterThanOrEqual(44)
    const touch = await page.context().newCDPSession(page)
    const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', x: number, y: number) =>
      touch.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] })
    const from = { x: handle.x + 22, y: handle.y + 22 }

    // On the card itself a finger starts nothing.
    await send('touchStart', 40, from.y)
    await send('touchMove', 60, from.y + 90)
    expect(await page.locator('[data-drag-ghost]').count()).toBe(0)
    await send('touchEnd', 0, 0)

    const goal = await middleOf(page, 'Applied')
    await send('touchStart', from.x, from.y)
    await send('touchMove', from.x, from.y + 20)
    await send('touchMove', goal.x, goal.y)
    expect(await page.locator('[data-drag-ghost]').count()).toBe(1)
    await shoot(page, 'dragging-375')
    await send('touchEnd', 0, 0)
    expect(await titles(page, 'Applied')).toContain('Backend developer')

    // A tap on it opens the places.
    await moveButton(page, 'Data analyst').tap()
    await page.getByRole('menuitem', { name: 'Applied' }).waitFor()
    expect((await page.getByRole('menuitem', { name: 'Applied' }).boundingBox())!.height).toBeGreaterThanOrEqual(44)
    await shoot(page, 'menu-375')
    await page.getByRole('menuitem', { name: 'Applied' }).tap()
    expect(await titles(page, 'Applied')).toContain('Data analyst')
    await close()
  }, TIMEOUT)

  test('the page scrolls while a card is held at its edge, and the place under it follows', async () => {
    const { page, close } = await at('/dnd?tall=1', { ...WIDE, height: 420 })
    await carry(page, 'Backend developer', { x: 640, y: 412 })
    await page.waitForFunction(() => window.scrollY > 100)
    await page.keyboard.press('Escape')
    await page.mouse.up()
    const stopped = await page.evaluate(() => window.scrollY)
    await page.waitForTimeout(150)
    expect(await page.evaluate(() => window.scrollY)).toBe(stopped)
    await close()
  }, TIMEOUT)

  for (const width of WIDTHS) {
    test(`fits a ${width.name}px window`, async () => {
      const { page, close } = await at('/dnd', width)
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true)
      await shoot(page, `board-${width.name}`)
      await page.evaluate(() => { document.documentElement.classList.add('dark') })
      await shoot(page, `board-dark-${width.name}`)
      await close()
    }, TIMEOUT)
  }

  test('the handle stands level with a title, a line of text or a control the height of a finger', async () => {
    for (const [path, width] of [['/dnd', WIDE], ['/dnd', PHONE], ['/dnd?control=1', WIDE], ['/dnd?control=1', PHONE]] as const) {
      const { page, close } = await at(path, width)
      const middle = async (name: string) => {
        const box = (await page.getByRole('button', { name, exact: true }).boundingBox())!

        return box.y + box.height / 2
      }
      expect(Math.abs(await middle('Tester') - await middle('Move Tester'))).toBeLessThanOrEqual(1.5)
      await shoot(page, `handle-${path.includes('control') ? 'control' : 'text'}-${width.name}`)
      await close()
    }
  }, TIMEOUT)

  test('says its words in eight languages, each naming the item', () => {
    const bundles = ['en', 'pl', 'ru', 'be', 'uk', 'es', 'de', 'fr'].map(lng =>
      JSON.parse(readFileSync(join(import.meta.dir, `../src/components/dnd/i18n/${lng}.json`), 'utf8')) as Record<string, string>)
    for (const bundle of bundles) {
      expect(Object.keys(bundle)).toEqual(['move', 'up', 'down', 'nowhere'])
      expect(bundle.move).toContain('{{item}}')
    }
    expect(new Set(bundles.map(bundle => bundle.nowhere)).size).toBe(8)
  })
})

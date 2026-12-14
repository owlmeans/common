import type { Locator, Page } from 'playwright'
import { TestKitMisconfigured } from '../errors.js'
import {
  DIALOG_CLOSE_SELECTOR, DIALOG_SETTLED_EXPRESSION, OPEN_DIALOG_SELECTOR, TEST_DIALOG_TIMEOUT_MS,
} from './consts.js'
import type { TestRecordDialogHelper } from './types.js'

/** The dialog helper of one page. */
export const makeRecordDialogHelper = (page: Page): TestRecordDialogHelper => {
  const settled = async (timeout: number): Promise<void> => {
    await page.waitForFunction(DIALOG_SETTLED_EXPRESSION, undefined, { timeout })
  }

  const wait: TestRecordDialogHelper['wait'] = async (opts = {}) => {
    const timeout = opts.timeoutMs ?? TEST_DIALOG_TIMEOUT_MS
    const dialog = opts.name != null
      ? page.getByRole('dialog', { name: opts.name })
      : page.locator(OPEN_DIALOG_SELECTOR).last()
    await dialog.waitFor({ state: 'visible', timeout })
    await settled(timeout)

    return dialog
  }

  const gone = async (dialog: Locator): Promise<void> => {
    await dialog.waitFor({ state: 'hidden', timeout: TEST_DIALOG_TIMEOUT_MS })
  }

  const close: TestRecordDialogHelper['close'] = async dialog => {
    const target = dialog ?? await wait()
    await target.locator(DIALOG_CLOSE_SELECTOR).first().click()
    await gone(target)
  }

  const clickOutside: TestRecordDialogHelper['clickOutside'] = async dialog => {
    const target = dialog ?? await wait()
    await settled(TEST_DIALOG_TIMEOUT_MS)
    const box = await target.boundingBox()
    const view = page.viewportSize()
    if (box == null || view == null) throw new TestKitMisconfigured('the dialog has no box to click outside of')
    const inside = (x: number, y: number): boolean => x >= box.x && x <= box.x + box.width && y >= box.y && y <= box.y + box.height
    const point = [[2, 2], [view.width - 3, view.height - 3], [2, view.height - 3], [view.width - 3, 2]]
      .find(([x, y]) => !inside(x!, y!))
    if (point == null) throw new TestKitMisconfigured('the dialog fills the viewport: there is no outside to click')
    await page.mouse.click(point[0]!, point[1]!)
    await gone(target)
  }

  return { wait, close, clickOutside }
}

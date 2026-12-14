import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import type { BrowserContext, Locator, Page } from 'playwright'
import { reportBoundHelper } from '@owlmeans/viable-common'
import { BROWSER_URL_SCHEMES, BrowserCloseReason } from './consts.js'
import { FUNCTION_SOURCE, SCREENSHOT_NAME_UNSAFE, TAB_GRACE_MS } from './consts.local.js'
import { BrowserSessionError } from './errors.js'
import { makeSessionCapture } from './capture.js'
import { makeSessionSnapshot } from './snapshot.js'
import { makeTargetLocator } from './locate.js'
import { makeUploadFiles } from './uploads.js'
import type { FileControlShape, SessionSettings } from './types.local.js'
import type { BrowserActionResult, BrowserFormField, BrowserSession } from './types.js'

/**
 * One session over a fresh browser context: it opens the context's page and owns the context from
 * then on — closing the session closes it. Its idle and total limits run from here. A tab the page
 * opens becomes the session's page (captured too) until it closes; then the newest tab left is.
 */
export const makeBrowserSession = async (context: BrowserContext, settings: SessionSettings): Promise<BrowserSession> => {
  const { id, limits, bounds, artifactsDir } = settings
  const uploads = makeUploadFiles(settings.uploadRoot)
  let page = await context.newPage()
  const capture = makeSessionCapture(page, bounds)
  let snapshots = makeSessionSnapshot(page, bounds)
  let targets = makeTargetLocator(page, snapshots)
  const openedAt = Date.now()
  const actionMs = Math.min(bounds.actionMs, limits.waitMs)
  /** The session's tabs, the newest last; `page` is one of them. */
  const tabs: Page[] = [page]
  let opened = 0

  const settle = (tab: Page): void => {
    tab.setDefaultTimeout(actionMs)
    tab.setDefaultNavigationTimeout(limits.waitMs)
  }
  settle(page)

  const use = (tab: Page): void => {
    page = tab
    snapshots = makeSessionSnapshot(tab, bounds)
    targets = makeTargetLocator(tab, snapshots)
  }

  let closedReason: BrowserCloseReason | undefined
  let markClosed: (reason: BrowserCloseReason) => void = () => undefined
  const closed = new Promise<BrowserCloseReason>(resolve => { markClosed = resolve })
  let idleTimer: NodeJS.Timeout | undefined
  let busy = 0
  let chain: Promise<unknown> = Promise.resolve()
  let shots = 0

  const whyClosed = (): string => {
    switch (closedReason) {
      case BrowserCloseReason.Idle: return `idle for ${limits.idleMs} ms`
      case BrowserCloseReason.Total: return `open for its whole ${limits.totalMs} ms`
      case BrowserCloseReason.Gone: return 'the page closed or crashed'
      default: return 'closed'
    }
  }

  const closedMessage = (): string => `browser session ${id} is closed (${whyClosed()}) — open a new one`

  const shutdown = async (reason: BrowserCloseReason): Promise<void> => {
    if (closedReason != null) return
    closedReason = reason
    clearTimeout(idleTimer)
    clearTimeout(totalTimer)
    capture.detach()
    try {
      await context.close()
    } catch {
      // Already gone with its browser: nothing left to release.
    }
    markClosed(reason)
  }

  const arm = (ms: number, reason: BrowserCloseReason): NodeJS.Timeout => {
    const timer = setTimeout(() => { void shutdown(reason) }, ms)
    timer.unref?.()

    return timer
  }

  const totalTimer = arm(limits.totalMs, BrowserCloseReason.Total)

  const idle = (): void => {
    clearTimeout(idleTimer)
    if (busy === 0 && closedReason == null) idleTimer = arm(limits.idleMs, BrowserCloseReason.Idle)
  }
  idle()

  /** A tab closed: the session goes on in the newest one left, and is gone with the last. */
  const dropped = (tab: Page): void => {
    const at = tabs.indexOf(tab)
    if (at >= 0) tabs.splice(at, 1)
    if (closedReason != null) return
    if (tabs.length === 0) {
      void shutdown(BrowserCloseReason.Gone)
      return
    }
    if (tab === page) use(tabs[tabs.length - 1]!)
  }

  const watch = (tab: Page): void => {
    tab.on('close', () => { dropped(tab) })
    // The session's own page crashing ends it; a background tab's crash only drops that tab.
    tab.on('crash', () => { if (tab === page) void shutdown(BrowserCloseReason.Gone); else dropped(tab) })
  }
  watch(page)

  context.on('page', tab => {
    if (closedReason != null || tabs.includes(tab)) return
    tabs.push(tab)
    opened++
    capture.attach(tab)
    settle(tab)
    watch(tab)
    use(tab)
  })

  /** One call at a time, the idle clock stopped while it runs. */
  const guarded = async <T>(fn: () => Promise<T>): Promise<T> => {
    const run = chain.then(async () => {
      busy++
      clearTimeout(idleTimer)
      try {
        return await fn()
      } finally {
        busy--
        idle()
      }
    })
    chain = run.then(() => undefined, () => undefined)

    return await run
  }

  const errorText = (error: unknown): string => {
    if (closedReason != null) return closedMessage()
    if (error instanceof BrowserSessionError) return error.message
    const message = error instanceof Error ? error.message : String(error)
    const first = message.split('\n').find(line => line.trim() !== '') ?? message
    const hint = error instanceof Error && error.name === 'TimeoutError'
      ? ' — the element may be hidden, disabled or covered; take a snapshot'
      : ''

    return reportBoundHelper.message(`${first.trim()}${hint}`, bounds.textBytes)
  }

  /** A deadline: the milliseconds left of `ms`, at least one. */
  const deadline = (ms: number): (() => number) => {
    const until = Date.now() + ms

    return () => Math.max(1, until - Date.now())
  }

  const ensureOpen = (): void => {
    if (closedReason != null) throw new BrowserSessionError(closedMessage())
  }

  /** A data call: refused once closed; any failure as a `BrowserSessionError`. */
  const data = async <T>(fn: () => Promise<T>): Promise<T> => await guarded(async () => {
    ensureOpen()
    try {
      return await fn()
    } catch (error) {
      throw error instanceof BrowserSessionError ? error : new BrowserSessionError(errorText(error))
    }
  })

  /** An action: never throws; answers where the page is, what it shows and what went wrong since it started. */
  const act = async (
    fn: () => Promise<Partial<BrowserActionResult> | void>, opensTabs = false
  ): Promise<BrowserActionResult> =>
    await guarded(async () => {
      if (closedReason != null) {
        return { ok: false, url: page.url(), error: closedMessage(), newConsoleErrors: 0, newFailedRequests: 0 }
      }
      const from = capture.mark()
      const openedBefore = opened
      const acting = page
      let extra: Partial<BrowserActionResult> = {}
      let error: string | undefined
      try {
        extra = (await fn()) ?? {}
        // A link's new tab opens a moment after the click (a script's window, during it): wait a little for it.
        if (opensTabs && opened === openedBefore) {
          await context.waitForEvent('page', { timeout: TAB_GRACE_MS }).catch(() => undefined)
        }
        await page.waitForLoadState('domcontentloaded', { timeout: actionMs }).catch(() => undefined)
      } catch (failure) {
        // A control that closes its own tab (`window.close()`) can fail the action's last step: the tab is
        // gone, the session went on in the tab left — that is the action's effect, not its failure.
        if (!(acting.isClosed() && closedReason == null && page !== acting)) error = errorText(failure)
        else await page.waitForLoadState('domcontentloaded', { timeout: actionMs }).catch(() => undefined)
      }
      const snapshot = settings.snapshots && closedReason == null
        ? await snapshots.take().catch(() => undefined)
        : undefined
      const since = capture.since(from)

      return {
        ...extra,
        ok: error == null,
        url: page.url(),
        ...(error != null ? { error } : {}),
        ...(snapshot != null ? { snapshot } : {}),
        newConsoleErrors: since.consoleErrors,
        newFailedRequests: since.failedRequests,
        ...(opened > openedBefore ? { newTabs: opened - openedBefore } : {}),
        ...(tabs.length > 1 ? { tabs: tabs.length } : {}),
      }
    })

  const checkUrl = (url: string): void => {
    if (typeof url !== 'string' || url.trim() === '') throw new BrowserSessionError('navigate needs a URL')
    let parsed: URL | undefined
    try {
      parsed = new URL(url)
    } catch {
      if (settings.baseUrl == null) {
        throw new BrowserSessionError(`"${url}" is relative and the session has no baseUrl — give an absolute http(s) URL`)
      }
    }
    if (parsed != null && !BROWSER_URL_SCHEMES.includes(parsed.protocol)) {
      throw new BrowserSessionError(`only http(s) pages are opened, not ${parsed.protocol}`)
    }
  }

  const fillField = async (field: BrowserFormField, timeout: () => number): Promise<void> => {
    const locator = await targets.resolve(field.target, timeout())
    if (typeof field.value === 'boolean') {
      await locator.setChecked(field.value, { timeout: timeout() })
    } else if (Array.isArray(field.value)) {
      await locator.selectOption(field.value, { timeout: timeout() })
    } else if (typeof field.value === 'string') {
      await locator.fill(field.value, { timeout: timeout() })
    } else {
      throw new BrowserSessionError('a field value is text, a boolean (check) or a list (select)')
    }
  }

  const session: BrowserSession = {
    id,
    openedAt,
    artifactsDir,

    navigate: async url => await act(async () => {
      checkUrl(url)
      const response = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: limits.waitMs })

      return response != null ? { status: response.status() } : {}
    }),

    back: async () => await act(async () => {
      await page.goBack({ waitUntil: 'domcontentloaded', timeout: limits.waitMs })
    }),

    snapshot: async (options = {}) => await data(async () => {
      const locator = options.target != null ? await targets.resolve(options.target, actionMs) : undefined

      return await snapshots.take({
        ...(locator != null ? { locator } : {}),
        ...(options.depth != null ? { depth: options.depth } : {}),
      })
    }),

    click: async (target, options = {}) => await act(async () => {
      const left = deadline(actionMs)
      const locator = await targets.resolve(target, left())
      if (options.double === true) {
        await locator.dblclick({ timeout: left() })
      } else {
        await locator.click({ timeout: left() })
      }
    }, true),

    type: async (target, text, options = {}) => await act(async () => {
      if (typeof text !== 'string') throw new BrowserSessionError('type needs text')
      const left = deadline(actionMs)
      const locator = await targets.resolve(target, left())
      if (options.slowly === true) {
        await locator.fill('', { timeout: left() })
        await locator.pressSequentially(text, { timeout: left() })
      } else {
        await locator.fill(text, { timeout: left() })
      }
      if (options.submit === true) await locator.press('Enter', { timeout: left() })
    }),

    fillForm: async fields => await act(async () => {
      if (!Array.isArray(fields) || fields.length === 0) throw new BrowserSessionError('fillForm needs at least one field')
      const left = deadline(limits.waitMs)
      for (const [index, field] of fields.entries()) {
        try {
          await fillField(field, () => Math.min(actionMs, left()))
        } catch (error) {
          throw new BrowserSessionError(`field ${index + 1} (${field?.target != null ? targets.describe(field.target) : '?'}): ${errorText(error)}`)
        }
      }
    }),

    select: async (target, values) => await act(async () => {
      if (!Array.isArray(values) || values.length === 0) throw new BrowserSessionError('select needs at least one value')
      const left = deadline(actionMs)
      await (await targets.resolve(target, left())).selectOption(values, { timeout: left() })
    }),

    check: async (target, checked = true) => await act(async () => {
      const left = deadline(actionMs)
      await (await targets.resolve(target, left())).setChecked(checked, { timeout: left() })
    }),

    press: async (key, target) => await act(async () => {
      if (typeof key !== 'string' || key === '') throw new BrowserSessionError('press needs a key (Enter, Escape, Control+A)')
      if (target == null) {
        await page.keyboard.press(key)
        return
      }
      const left = deadline(actionMs)
      await (await targets.resolve(target, left())).press(key, { timeout: left() })
    }, true),

    hover: async target => await act(async () => {
      const left = deadline(actionMs)
      await (await targets.resolve(target, left())).hover({ timeout: left() })
    }),

    upload: async (target, files) => await act(async () => {
      const paths = await uploads.resolve(files)
      const left = deadline(actionMs)
      const locator = await targets.resolve(target, left())
      // A file input — or a label of one — takes the files directly, visible or not.
      const input = await locator.evaluate((element: unknown) => {
        // This package compiles without the DOM library: the element is read by its shape.
        const node = element as FileControlShape
        const control = node.tagName === 'LABEL' ? node.control : node

        return control?.tagName === 'INPUT' && control.type === 'file'
      }, undefined, { timeout: left() })
      if (input) {
        await locator.setInputFiles(paths, { timeout: left() })
        return
      }
      // Anything else is pressed the way a person opens the file dialog, and the dialog answered.
      const chooser = page.waitForEvent('filechooser', { timeout: left() })
      chooser.catch(() => undefined)
      await locator.click({ timeout: left() })
      try {
        await (await chooser).setFiles(paths, { timeout: left() })
      } catch (error) {
        if (error instanceof Error && error.name === 'TimeoutError') {
          throw new BrowserSessionError(`${targets.describe(target)} opened no file dialog — target the file input, its label, or the control that opens the dialog`)
        }
        throw error
      }
    }),

    waitFor: async condition => await act(async () => {
      const { text, textGone, target, targetGone } = condition ?? {}
      if (text == null && textGone == null && target == null && targetGone == null) {
        throw new BrowserSessionError('waitFor needs text, textGone, target or targetGone')
      }
      const ms = Math.min(condition.timeMs ?? actionMs, limits.waitMs)
      const left = deadline(ms)
      const until = async (locator: Locator, state: 'visible' | 'detached', what: string): Promise<void> => {
        try {
          await locator.filter({ visible: true }).first().waitFor({ state, timeout: left() })
        } catch (error) {
          if (error instanceof Error && error.name === 'TimeoutError') {
            throw new BrowserSessionError(`waited ${ms} ms for ${what}; it did not happen`)
          }
          throw error
        }
      }
      if (text != null) await until(page.getByText(text), 'visible', `the text "${text}"`)
      if (textGone != null) await until(page.getByText(textGone), 'detached', `the text "${textGone}" to go`)
      if (target != null) await until(targets.locatorOf(target), 'visible', targets.describe(target))
      if (targetGone != null) await until(targets.locatorOf(targetGone), 'detached', `${targets.describe(targetGone)} to go`)
    }),

    evaluate: async (expression, options = {}) => await data(async () => {
      if (typeof expression !== 'string' || expression.trim() === '') {
        throw new BrowserSessionError('evaluate needs an expression')
      }
      const ms = Math.min(options.timeMs ?? bounds.evaluateMs, limits.waitMs)
      const source = FUNCTION_SOURCE.test(expression) ? `(${expression})()` : expression
      let timer: NodeJS.Timeout | undefined
      const late = new Promise<never>((_resolve, reject) => {
        timer = setTimeout(() => { reject(new BrowserSessionError(`evaluate ran longer than ${ms} ms`)) }, ms)
      })
      try {
        const value: unknown = await Promise.race([page.evaluate(source), late])
        const json = value === undefined ? 'undefined' : (JSON.stringify(value) ?? String(value))
        const bounded = reportBoundHelper.message(json, bounds.evaluateBytes)

        return { value: bounded, truncated: bounded !== json }
      } catch (error) {
        throw error instanceof BrowserSessionError ? error : new BrowserSessionError(`evaluate failed: ${errorText(error)}`)
      } finally {
        clearTimeout(timer)
      }
    }),

    screenshot: async (options = {}) => await data(async () => {
      await mkdir(artifactsDir, { recursive: true })
      const name = (options.name ?? 'page').replace(SCREENSHOT_NAME_UNSAFE, '-').slice(0, 60) || 'page'
      const path = join(artifactsDir, `${String(++shots).padStart(3, '0')}-${name}.png`)
      const shot = { path, timeout: actionMs, animations: 'disabled' as const, caret: 'hide' as const }
      const bytes = options.target != null
        ? await (await targets.resolve(options.target, actionMs)).screenshot(shot)
        : await page.screenshot({ ...shot, fullPage: options.fullPage === true })

      return { path, bytes: bytes.length }
    }),

    console: async filter => {
      if (closedReason == null) idle()

      return capture.console(filter)
    },

    network: async filter => {
      if (closedReason == null) idle()

      return capture.network(filter)
    },

    close: async () => { await shutdown(BrowserCloseReason.Closed) },

    isClosed: () => closedReason != null,

    whenClosed: async () => await closed,
  }

  return session
}

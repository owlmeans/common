import { randomUUID } from 'node:crypto'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { BrowserContext } from 'playwright'
import { BROWSER_SESSION_LIMITS } from '@owlmeans/viable-common'
import { browserHelper } from './browser.js'
import {
  BROWSER_ARTIFACTS_FOLDER, BROWSER_RECENT_SESSIONS, BROWSER_SESSION_BOUNDS, BROWSER_SESSION_DEFAULTS,
  BROWSER_SESSION_ID_PREFIX, BrowserAction,
} from './session/consts.js'
import { makeBrowserSession } from './session/browser-session.js'
import { makeSessionDispatch } from './session/dispatch.js'
import { BrowserSessionError } from './session/errors.js'
import type { SessionEntry } from './session/types.local.js'
import type { BrowserSessionHelper, BrowserSessionHelperOptions, BrowserSessionLimits } from './session/types.js'

/**
 * The browser sessions of one process: each a fresh context of one shared browser, at most
 * `limits.sessions` at once, and the `{ session, action, args }` wire over them.
 */
export const createBrowserSessionHelper = (options: BrowserSessionHelperOptions = {}): BrowserSessionHelper => {
  const limits: BrowserSessionLimits = Object.freeze({ ...BROWSER_SESSION_LIMITS, ...options.limits })
  const live = new Map<string, SessionEntry>()
  // Closed sessions stay answerable for a while: an action says why it closed, console and network still read.
  const recent = new Map<string, SessionEntry>()
  let opening = 0

  const browserOf = options.browser ?? (async () => await browserHelper.launchBrowser(options.launch))

  const retire = (id: string, entry: SessionEntry): void => {
    live.delete(id)
    recent.delete(id)
    recent.set(id, entry)
    for (const old of recent.keys()) {
      if (recent.size <= BROWSER_RECENT_SESSIONS) break
      recent.delete(old)
    }
  }

  const missing = (id: string): string => `no browser session "${id}" — open one first`

  const open: BrowserSessionHelper['open'] = async (settings = {}) => {
    if (live.size + opening >= limits.sessions) {
      throw new BrowserSessionError(`at most ${limits.sessions} browser sessions may be open at once — close one of: ${[...live.keys()].join(', ')}`)
    }
    const id = settings.id ?? `${BROWSER_SESSION_ID_PREFIX}${randomUUID().slice(0, 8)}`
    if (live.has(id)) throw new BrowserSessionError(`browser session "${id}" is already open`)

    opening++
    let context: BrowserContext | undefined
    let entry: SessionEntry
    try {
      const browser = await browserOf()
      context = await browser.newContext({
        viewport: settings.viewport ?? BROWSER_SESSION_DEFAULTS.viewport,
        locale: settings.locale ?? BROWSER_SESSION_DEFAULTS.locale,
        timezoneId: settings.timezoneId ?? BROWSER_SESSION_DEFAULTS.timezoneId,
        colorScheme: settings.colorScheme ?? BROWSER_SESSION_DEFAULTS.colorScheme,
        reducedMotion: BROWSER_SESSION_DEFAULTS.reducedMotion,
        ...(settings.baseUrl != null ? { baseURL: settings.baseUrl } : {}),
        ...(settings.touch === true ? { hasTouch: true, isMobile: true } : {}),
      })
      if (settings.prepare != null) await settings.prepare(context)
      const session = await makeBrowserSession(context, {
        id,
        ...(settings.baseUrl != null ? { baseUrl: settings.baseUrl } : {}),
        artifactsDir: settings.artifactsDir ?? join(options.artifactsDir ?? join(tmpdir(), BROWSER_ARTIFACTS_FOLDER), id),
        limits,
        bounds: Object.freeze({ ...BROWSER_SESSION_BOUNDS, ...settings.bounds }),
        snapshots: settings.snapshots !== false,
        ...((settings.uploadRoot ?? options.uploadRoot) != null ? { uploadRoot: settings.uploadRoot ?? options.uploadRoot } : {}),
      })
      entry = { session, dispatch: makeSessionDispatch(session) }
      live.set(id, entry)
      void session.whenClosed().then(() => { retire(id, entry) })
    } catch (error) {
      try {
        await context?.close()
      } catch {
        // The context went with its browser: nothing left to release.
      }
      if (error instanceof BrowserSessionError) throw error
      const first = (error instanceof Error ? error.message : String(error)).split('\n')[0]
      throw new BrowserSessionError(`the browser session did not open: ${first}`)
    } finally {
      opening--
    }

    if (settings.url != null) {
      const first = await entry.session.navigate(settings.url)
      if (!first.ok) {
        await entry.session.close()
        throw new BrowserSessionError(`the first page did not open: ${first.error ?? first.url}`)
      }
    }

    return entry.session
  }

  const get: BrowserSessionHelper['get'] = id => live.get(id)?.session

  const count: BrowserSessionHelper['count'] = () => live.size

  const close: BrowserSessionHelper['close'] = async id => {
    const entry = live.get(id) ?? recent.get(id)
    if (entry == null) return { session: id, ok: false, error: missing(id) }
    await entry.session.close()

    return { session: id, ok: true, result: { closed: await entry.session.whenClosed() } }
  }

  const act: BrowserSessionHelper['act'] = async envelope => {
    const id = envelope?.session
    if (typeof id !== 'string' || id === '') return { session: String(id ?? ''), ok: false, error: 'the envelope names no session' }
    if (envelope.action === BrowserAction.Close) return await close(id)
    const entry = live.get(id) ?? recent.get(id)
    if (entry == null) return { session: id, ok: false, error: missing(id) }

    return { session: id, ...await entry.dispatch.run(envelope.action, envelope.args) }
  }

  const closeAll: BrowserSessionHelper['closeAll'] = async () => {
    await Promise.all([...live.values()].map(async entry => { await entry.session.close() }))
  }

  return { limits, open, get, count, act, close, closeAll }
}

export const browserSessionHelper = createBrowserSessionHelper()

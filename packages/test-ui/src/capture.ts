import type { ConsoleMessage, Page, Request, Response } from 'playwright'
import { BROWSER_CAPTURE_BOUNDS, BROWSER_CONSOLE_LEVELS, BROWSER_STATIC_RESOURCES, BrowserConsoleLevel } from './capture/consts.js'
import { CAPTURE_CALL_RESOURCES, CAPTURE_CUT_MARK } from './capture/consts.local.js'
import { BrowserCaptureError } from './capture/errors.js'
import type {
  BrowserCapture, BrowserCaptureBounds, BrowserCaptureList, BrowserCaptureOptions, BrowserCapturedConsoleEntry,
  BrowserConsoleEntry, BrowserConsoleFilter, BrowserNetworkEntry, BrowserNetworkFilter, BrowserTextCut,
} from './capture/types.js'

/**
 * Capture a page's console and network — and those of every page attached after it — in ring buffers
 * bounded by `options.bounds`; with `bareUrls`, URLs lose their query and fragment; texts are cut by
 * `options.cut`.
 */
export const makeBrowserCapture = (page: Page, options: BrowserCaptureOptions = {}): BrowserCapture => {
  const bounds: BrowserCaptureBounds = { ...BROWSER_CAPTURE_BOUNDS, ...options.bounds }

  /** The default cut: whole characters up to `maxBytes` UTF-8 bytes, the mark included. */
  const utf8Cut: BrowserTextCut = (text, maxBytes) => {
    const encoder = new TextEncoder()
    if (encoder.encode(text).length <= maxBytes) return text
    const room = maxBytes - encoder.encode(CAPTURE_CUT_MARK).length
    if (room <= 0) return ''
    let kept = ''
    let size = 0
    for (const char of text) {
      const next = encoder.encode(char).length
      if (size + next > room) break
      kept += char
      size += next
    }

    return kept + CAPTURE_CUT_MARK
  }
  const cut: BrowserTextCut = options.cut ?? utf8Cut
  const consoleEntries: BrowserCapturedConsoleEntry[] = []
  const networkEntries: BrowserNetworkEntry[] = []
  let consoleSeq = 0
  let networkSeq = 0
  let consoleDropped = 0
  let networkDropped = 0

  const push = <T>(list: T[], entry: T, max: number): number => {
    list.push(entry)
    if (list.length <= max) return 0
    list.splice(0, list.length - max)

    return 1
  }

  const levelOf = (type: string): BrowserConsoleLevel => {
    switch (type) {
      case 'error': case 'assert': return BrowserConsoleLevel.Error
      case 'warning': return BrowserConsoleLevel.Warning
      case 'log': case 'info': return BrowserConsoleLevel.Info
      default: return BrowserConsoleLevel.Debug
    }
  }

  const bare = (url: string): string => {
    if (url.startsWith('data:')) return 'data:…'
    try {
      const parsed = new URL(url)

      return `${parsed.origin}${parsed.pathname}`
    } catch {
      return url.split(/[?#]/)[0] ?? url
    }
  }

  const urlOf = (raw: string): string => {
    const url = options.bareUrls === true ? bare(raw) : raw

    return url.length <= bounds.urlChars ? url : `${url.slice(0, bounds.urlChars)}…`
  }

  const onConsole = (message: ConsoleMessage): void => {
    const where = message.location()
    const type = message.type()
    consoleDropped += push(consoleEntries, {
      seq: ++consoleSeq,
      at: Date.now(),
      level: levelOf(type),
      kind: 'console',
      text: cut(message.text(), bounds.textBytes),
      ...(where?.url != null && where.url !== '' ? { location: `${urlOf(where.url)}:${where.lineNumber}` } : {}),
      type,
    }, bounds.consoleEntries)
  }

  const onPageError = (error: Error): void => {
    consoleDropped += push(consoleEntries, {
      seq: ++consoleSeq,
      at: Date.now(),
      level: BrowserConsoleLevel.Error,
      kind: 'pageerror',
      text: cut(`${error.name}: ${error.message}`, bounds.textBytes),
      type: 'pageerror',
    }, bounds.consoleEntries)
  }

  const record = (request: Request, status: number | null, failure?: string): BrowserNetworkEntry | null => {
    if (request.url().startsWith('data:')) return null
    const entry: BrowserNetworkEntry = {
      seq: ++networkSeq,
      at: Date.now(),
      method: request.method(),
      url: urlOf(request.url()),
      status,
      resourceType: request.resourceType(),
      ...(failure != null ? { failure: cut(failure, bounds.textBytes) } : {}),
    }
    networkDropped += push(networkEntries, entry, bounds.networkEntries)

    return entry
  }

  const onResponse = (response: Response): void => {
    const entry = record(response.request(), response.status())
    const { answerOf } = options
    if (entry == null || answerOf == null || response.status() < 400 || !CAPTURE_CALL_RESOURCES.includes(entry.resourceType)) return
    // A page that has left takes the body with it: the entry then stands without an answer.
    response.text().then(body => {
      const answer = cut(answerOf(body).trim(), bounds.textBytes)
      if (answer !== '') entry.answer = answer
    }).catch(() => undefined)
  }

  const onRequestFailed = (request: Request): void => {
    record(request, null, request.failure()?.errorText ?? 'failed')
  }

  const pages = new Set<Page>()

  const attach: BrowserCapture['attach'] = next => {
    if (pages.has(next)) return
    pages.add(next)
    next.on('console', onConsole)
    next.on('pageerror', onPageError)
    next.on('response', onResponse)
    next.on('requestfailed', onRequestFailed)
  }
  attach(page)

  const isFailed = (entry: BrowserNetworkEntry): boolean =>
    entry.failure != null || (entry.status != null && entry.status >= 400)

  const limitOf = (limit?: number): number =>
    Math.max(1, Math.min(limit ?? bounds.listLimit, bounds.listLimit))

  const newest = <T>(matching: T[], limit: number | undefined, dropped: number): BrowserCaptureList<T> => {
    const count = limitOf(limit)
    const entries = matching.slice(-count)

    return { entries, more: matching.length - entries.length, dropped }
  }

  /** A listed console entry: the console method stays with the capture. */
  const listed = ({ type: _type, ...entry }: BrowserCapturedConsoleEntry): BrowserConsoleEntry => entry

  const mark: BrowserCapture['mark'] = () => ({ console: consoleSeq, network: networkSeq })

  const since: BrowserCapture['since'] = from => ({
    consoleErrors: consoleEntries
      .filter(entry => entry.seq > from.console && entry.level === BrowserConsoleLevel.Error).length,
    failedRequests: networkEntries.filter(entry => entry.seq > from.network && isFailed(entry)).length,
  })

  const consoleList: BrowserCapture['console'] = (filter: BrowserConsoleFilter = {}) => {
    const threshold = BROWSER_CONSOLE_LEVELS.indexOf(filter.level ?? BrowserConsoleLevel.Info)
    if (threshold < 0) {
      throw new BrowserCaptureError(`unknown console level "${filter.level}"; one of: ${BROWSER_CONSOLE_LEVELS.join(', ')}`)
    }
    const matching = consoleEntries.filter(entry => BROWSER_CONSOLE_LEVELS.indexOf(entry.level) <= threshold)
    const list = newest(matching, filter.limit, consoleDropped)

    return { ...list, entries: list.entries.map(listed) }
  }

  const networkList: BrowserCapture['network'] = (filter: BrowserNetworkFilter = {}) => {
    let pattern: RegExp | undefined
    if (filter.urlPattern != null) {
      try {
        pattern = new RegExp(filter.urlPattern)
      } catch (error) {
        throw new BrowserCaptureError(`urlPattern is not a regular expression: ${(error as Error).message}`)
      }
    }
    const matching = networkEntries.filter(entry => {
      if (filter.failedOnly === true && !isFailed(entry)) return false
      if (filter.includeStatic !== true && !isFailed(entry) && BROWSER_STATIC_RESOURCES.includes(entry.resourceType)) {
        return false
      }

      return pattern == null || pattern.test(entry.url)
    })

    return newest(matching, filter.limit, networkDropped)
  }

  const entries: BrowserCapture['entries'] = () => ({ console: [...consoleEntries], network: [...networkEntries] })

  const detach: BrowserCapture['detach'] = () => {
    pages.forEach(each => {
      each.off('console', onConsole)
      each.off('pageerror', onPageError)
      each.off('response', onResponse)
      each.off('requestfailed', onRequestFailed)
    })
    pages.clear()
  }

  return { mark, since, console: consoleList, network: networkList, entries, attach, detach }
}

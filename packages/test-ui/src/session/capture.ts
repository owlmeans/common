import type { ConsoleMessage, Page, Request, Response } from 'playwright'
import { reportBoundHelper } from '@owlmeans/viable-common'
import { BROWSER_CONSOLE_LEVELS, BROWSER_STATIC_RESOURCES, BrowserConsoleLevel } from './consts.js'
import { BrowserSessionError } from './errors.js'
import type { CaptureMark, SessionCapture } from './types.local.js'
import type {
  BrowserCaptureList, BrowserConsoleEntry, BrowserConsoleFilter, BrowserNetworkEntry, BrowserNetworkFilter,
  BrowserSessionBounds,
} from './types.js'

/** Console and network capture of a session's pages (its tabs), in ring buffers bounded by `bounds`. */
export const makeSessionCapture = (page: Page, bounds: BrowserSessionBounds): SessionCapture => {
  const consoleEntries: BrowserConsoleEntry[] = []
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

  const cutUrl = (url: string): string =>
    url.length <= bounds.urlChars ? url : `${url.slice(0, bounds.urlChars)}…`

  const onConsole = (message: ConsoleMessage): void => {
    const where = message.location()
    consoleDropped += push(consoleEntries, {
      seq: ++consoleSeq,
      at: Date.now(),
      level: levelOf(message.type()),
      kind: 'console',
      text: reportBoundHelper.message(message.text(), bounds.textBytes),
      ...(where?.url != null && where.url !== '' ? { location: `${cutUrl(where.url)}:${where.lineNumber}` } : {}),
    }, bounds.consoleEntries)
  }

  const onPageError = (error: Error): void => {
    consoleDropped += push(consoleEntries, {
      seq: ++consoleSeq,
      at: Date.now(),
      level: BrowserConsoleLevel.Error,
      kind: 'pageerror',
      text: reportBoundHelper.message(`${error.name}: ${error.message}`, bounds.textBytes),
    }, bounds.consoleEntries)
  }

  const record = (request: Request, status: number | null, failure?: string): void => {
    if (request.url().startsWith('data:')) return
    networkDropped += push(networkEntries, {
      seq: ++networkSeq,
      at: Date.now(),
      method: request.method(),
      url: cutUrl(request.url()),
      status,
      resourceType: request.resourceType(),
      ...(failure != null ? { failure: reportBoundHelper.message(failure, bounds.textBytes) } : {}),
    }, bounds.networkEntries)
  }

  const onResponse = (response: Response): void => { record(response.request(), response.status()) }

  const onRequestFailed = (request: Request): void => {
    record(request, null, request.failure()?.errorText ?? 'failed')
  }

  const pages = new Set<Page>()

  const attach: SessionCapture['attach'] = next => {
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

  const mark: SessionCapture['mark'] = () => ({ console: consoleSeq, network: networkSeq })

  const since: SessionCapture['since'] = (from: CaptureMark) => ({
    consoleErrors: consoleEntries
      .filter(entry => entry.seq > from.console && entry.level === BrowserConsoleLevel.Error).length,
    failedRequests: networkEntries.filter(entry => entry.seq > from.network && isFailed(entry)).length,
  })

  const consoleList: SessionCapture['console'] = (filter: BrowserConsoleFilter = {}) => {
    const threshold = BROWSER_CONSOLE_LEVELS.indexOf(filter.level ?? BrowserConsoleLevel.Info)
    if (threshold < 0) {
      throw new BrowserSessionError(`unknown console level "${filter.level}"; one of: ${BROWSER_CONSOLE_LEVELS.join(', ')}`)
    }
    const matching = consoleEntries.filter(entry => BROWSER_CONSOLE_LEVELS.indexOf(entry.level) <= threshold)

    return newest(matching, filter.limit, consoleDropped)
  }

  const networkList: SessionCapture['network'] = (filter: BrowserNetworkFilter = {}) => {
    let pattern: RegExp | undefined
    if (filter.urlPattern != null) {
      try {
        pattern = new RegExp(filter.urlPattern)
      } catch (error) {
        throw new BrowserSessionError(`urlPattern is not a regular expression: ${(error as Error).message}`)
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

  const detach: SessionCapture['detach'] = () => {
    pages.forEach(each => {
      each.off('console', onConsole)
      each.off('pageerror', onPageError)
      each.off('response', onResponse)
      each.off('requestfailed', onRequestFailed)
    })
    pages.clear()
  }

  return { mark, since, console: consoleList, network: networkList, attach, detach }
}

import type { Page } from 'playwright'
import { TEST_CONSOLE_LIMIT, TEST_CONSOLE_TEXT_MAX, TEST_NETWORK_LIMIT } from './consts.js'
import type { TestConsoleEntry, TestNetworkEntry } from './types.js'
import type { SessionCapture } from './types.local.js'

/** Starts capturing a page's console and network: bounded, URLs without query or fragment. */
export const makeSessionCapture = (page: Page): SessionCapture => {
  const lines: TestConsoleEntry[] = []
  const exchanges: TestNetworkEntry[] = []

  const push = <T>(list: T[], entry: T, limit: number): void => {
    list.push(entry)
    if (list.length > limit) list.splice(0, list.length - limit)
  }
  const now = (): string => new Date().toISOString()
  const clip = (text: string): string => text.length > TEST_CONSOLE_TEXT_MAX ? `${text.slice(0, TEST_CONSOLE_TEXT_MAX)}…` : text
  const bare = (raw: string): string => {
    if (raw.startsWith('data:')) return 'data:…'
    try {
      const url = new URL(raw)

      return `${url.origin}${url.pathname}`
    } catch {
      return raw.split(/[?#]/)[0] ?? raw
    }
  }

  page.on('console', message => {
    const location = message.location()
    push(lines, {
      at: now(),
      type: message.type(),
      text: clip(message.text()),
      ...(location.url !== '' ? { location: `${bare(location.url)}:${location.lineNumber}` } : {}),
    }, TEST_CONSOLE_LIMIT)
  })
  page.on('pageerror', error => { push(lines, { at: now(), type: 'pageerror', text: clip(error.message) }, TEST_CONSOLE_LIMIT) })
  page.on('response', response => {
    const request = response.request()
    push(exchanges, {
      at: now(), method: request.method(), url: bare(response.url()), status: response.status(), resource: request.resourceType(),
    }, TEST_NETWORK_LIMIT)
  })
  page.on('requestfailed', request => {
    push(exchanges, {
      at: now(), method: request.method(), url: bare(request.url()), failure: request.failure()?.errorText ?? 'failed',
      resource: request.resourceType(),
    }, TEST_NETWORK_LIMIT)
  })

  return { console: () => [...lines], network: () => [...exchanges] }
}

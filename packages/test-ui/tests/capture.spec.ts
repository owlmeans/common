import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { browserHelper } from '../src/browser.js'
import { BROWSER_SESSION_DEFAULTS } from '../src/browser/consts.js'
import { makeBrowserCapture } from '../src/capture.js'
import { BROWSER_CAPTURE_BOUNDS, BrowserConsoleLevel } from '../src/capture/consts.js'
import { BrowserCaptureError } from '../src/capture/errors.js'

const TIMEOUT = 30_000

/** A page that logs, fails one request and answers another — on Bun, 127.0.0.1, a free port. */
const serve = () => Bun.serve({
  hostname: '127.0.0.1',
  port: 0,
  fetch: request => {
    switch (new URL(request.url).pathname) {
      case '/': return new Response(`<!doctype html><html lang="en"><head><title>Capture</title></head><body><main>
        <h1>Capture</h1>
        <script>
          console.log('hello')
          console.debug('quiet')
          console.log('é'.repeat(${BROWSER_CAPTURE_BOUNDS.textBytes}))
          fetch('/api/items?token=secret#part').then(() => fetch('/api/missing')).then(() => console.error('done'))
        </script>
      </main></body></html>`, { headers: { 'content-type': 'text/html; charset=utf-8' } })
      case '/api/items': return Response.json([{ name: 'Hammer' }])
      case '/favicon.ico': return new Response(null, { status: 204 })
      default: return new Response('not here', { status: 404 })
    }
  },
})

/** Wait until `check` holds — the page's script runs after `goto` returns. */
const until = async (check: () => boolean, ms = 10_000): Promise<void> => {
  const deadline = Date.now() + ms
  while (!check()) {
    if (Date.now() > deadline) throw new Error('the page never got there')
    await Bun.sleep(25)
  }
}

let server: ReturnType<typeof serve>
let baseUrl = ''

beforeAll(() => {
  server = serve()
  baseUrl = `http://127.0.0.1:${server.port}`
})

afterAll(async () => {
  await server.stop(true)
  await browserHelper.closeBrowser()
})

describe('browser capture', () => {
  test('records console and network in bounded lists, a long text cut at a whole character', async () => {
    await browserHelper.withPage(async page => {
      const capture = makeBrowserCapture(page)
      await page.goto(`${baseUrl}/`)
      await page.waitForFunction(() => document.title === 'Capture')
      await until(() => capture.console().entries.some(entry => entry.text === 'done'))

      const lines = capture.console().entries.map(entry => entry.text)
      expect(lines[0]).toBe('hello')
      expect(lines).not.toContain('quiet')
      expect(capture.console({ level: BrowserConsoleLevel.Debug }).entries.map(entry => entry.text)).toContain('quiet')
      const long = lines[1]!
      expect(long.endsWith('…')).toBe(true)
      expect(new TextEncoder().encode(long).length).toBeLessThanOrEqual(BROWSER_CAPTURE_BOUNDS.textBytes)

      const failed = capture.network({ failedOnly: true }).entries
      expect(failed.map(entry => [new URL(entry.url).pathname, entry.status])).toEqual([['/api/missing', 404]])
      expect(capture.network({ urlPattern: 'token=secret' }).entries).toHaveLength(1)
      capture.detach()
    })
  }, TIMEOUT)

  test('takes the caller\'s cut and bounds; bare URLs lose their query', async () => {
    await browserHelper.withPage(async page => {
      const capture = makeBrowserCapture(page, {
        bareUrls: true,
        bounds: { textBytes: 32, listLimit: 2 },
        cut: (text, maxBytes) => text.length > 4 ? `${text.slice(0, 4)}<cut:${maxBytes}>` : text,
      })
      await page.goto(`${baseUrl}/`)
      await until(() => capture.console().entries.some(entry => entry.text === 'done'))

      // The browser reports the 404 as a console error of its own, before the page's `done`.
      expect(capture.console().entries.map(entry => entry.text)).toEqual(['Fail<cut:32>', 'done'])
      expect(capture.console().more).toBe(2)
      expect(capture.entries().console.map(entry => entry.text)).toContain('éééé<cut:32>')
      expect(capture.network({ urlPattern: '/api/items' }).entries.map(entry => entry.url)).toEqual([`${baseUrl}/api/items`])
      capture.detach()
    })
  }, TIMEOUT)

  test('keeps what a refused call answered, as its reader gives it, and nothing without one', async () => {
    await browserHelper.withPage(async page => {
      const read = makeBrowserCapture(page, { answerOf: body => body.toUpperCase() })
      const plain = makeBrowserCapture(page)
      await page.goto(`${baseUrl}/`)
      await until(() => read.network({ failedOnly: true }).entries.some(entry => entry.answer != null))

      expect(read.network({ failedOnly: true }).entries.map(entry => entry.answer)).toEqual(['NOT HERE'])
      expect(read.network({ urlPattern: '/api/items' }).entries[0]!.answer).toBeUndefined()
      expect(plain.network({ failedOnly: true }).entries[0]!.answer).toBeUndefined()
      read.detach()
      plain.detach()
    })
  }, TIMEOUT)

  test('refuses an unknown level and a pattern that is no regular expression', async () => {
    await browserHelper.withPage(async page => {
      const capture = makeBrowserCapture(page)

      expect(() => capture.console({ level: 'loud' as BrowserConsoleLevel })).toThrow(BrowserCaptureError)
      expect(() => capture.network({ urlPattern: '(' })).toThrow(BrowserCaptureError)
      capture.detach()
    })
  }, TIMEOUT)

  test('the fixed context defaults stay generic', () => {
    expect(BROWSER_SESSION_DEFAULTS).toEqual({
      viewport: { width: 1280, height: 800 }, locale: 'en-US', timezoneId: 'UTC', colorScheme: 'light', reducedMotion: 'reduce',
    })
  })
})

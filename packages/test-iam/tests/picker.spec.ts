import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { existsSync } from 'node:fs'
import { createHash, randomBytes } from 'node:crypto'
import type { Server } from 'bun'
import { chromium } from 'playwright'
import type { Browser } from 'playwright'
import type { IamMock } from '../src/types.js'
import { OWNER, startFixture } from './_tools/fixtures.js'

// A cold chromium launch is paid by the first test.
const TIMEOUT = 30_000
const APP = 'picker-app'
// Skipped, never failed, on a machine without the pinned chromium.
const NO_BROWSER = !existsSync(chromium.executablePath())

let mock: IamMock
let browser: Browser
let app: Server<undefined>
let callback: string

const authorizeUrl = (): string => {
  const url = new URL(`${mock.issuer}/auth`)
  url.searchParams.set('client_id', APP)
  url.searchParams.set('response_type', 'code')
  url.searchParams.set('scope', 'openid')
  url.searchParams.set('redirect_uri', callback)
  url.searchParams.set('code_challenge', createHash('sha256').update(randomBytes(32).toString('base64url')).digest('base64url'))
  url.searchParams.set('code_challenge_method', 'S256')

  return url.toString()
}

beforeAll(async () => {
  if (NO_BROWSER) return
  app = Bun.serve({
    port: 0, hostname: '127.0.0.1',
    fetch: () => new Response('<!DOCTYPE html><title>Signed in</title><p>Signed in</p>', { headers: { 'content-type': 'text/html' } }),
  })
  callback = `http://127.0.0.1:${app.port}/callback`
  mock = await startFixture()
  await mock.clients.register(APP, { entityId: OWNER, redirectUris: [callback], secret: 'picker-secret' })
  browser = await chromium.launch()
})

afterAll(async () => {
  if (NO_BROWSER) return
  await browser.close()
  await mock.stop()
  await app.stop(true)
})

describe('@owlmeans/test-iam — the persona picker in a browser', () => {
  test.skipIf(NO_BROWSER)('every enabled persona is a button named by its label; choosing one returns to the app', async () => {
    const page = await browser.newPage()
    try {
      await page.goto(authorizeUrl())

      await page.getByRole('heading', { name: 'Choose a persona' }).waitFor()
      expect(await page.getByRole('form', { name: 'Personas' }).isVisible()).toBeTrue()
      const alice = page.getByRole('button', { name: 'Alice Owner', exact: true })
      expect(await alice.count()).toBe(1)
      expect(await page.getByRole('button', { name: 'Bob Member', exact: true }).isVisible()).toBeTrue()
      expect(await page.getByRole('button', { name: 'Carol Disabled' }).count()).toBe(0)
      expect(await page.getByRole('button', { name: 'Cancel', exact: true }).isVisible()).toBeTrue()
      expect(await page.getByText('alice@example.test').isVisible()).toBeTrue()

      await alice.click()
      await page.waitForURL(url => url.toString().startsWith(callback))
      expect(new URL(page.url()).searchParams.get('code')).toBeString()
      expect(mock.events().some(event => event.kind === 'sign-in' && event.persona === 'alice' && event.detail === 'picker')).toBeTrue()
    } finally {
      await page.close()
    }
  }, TIMEOUT)

  test.skipIf(NO_BROWSER)('a persona\'s identity cookies sign the browser in without the picker', async () => {
    const context = await browser.newContext()
    try {
      const bob = mock.identities().find(identity => identity.persona === 'bob')!
      await context.addCookies(bob.cookies)
      const page = await context.newPage()

      await page.goto(authorizeUrl())
      await page.waitForURL(url => url.toString().startsWith(callback))
      expect(new URL(page.url()).searchParams.get('code')).toBeString()
      expect(mock.events().some(event => event.kind === 'sign-in' && event.persona === 'bob' && event.detail === 'cookie')).toBeTrue()
    } finally {
      await context.close()
    }
  }, TIMEOUT)
})

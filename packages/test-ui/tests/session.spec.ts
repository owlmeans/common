import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { browserHelper } from '../src/browser.js'
import { createBrowserSessionHelper } from '../src/session.js'
import { BrowserCloseReason, BrowserConsoleLevel } from '../src/session/consts.js'
import type { BrowserSession, BrowserSessionHelper, BrowserSnapshot, BrowserTarget } from '../src/session/types.js'
import { serveSessionFixture } from './context.js'
import type { SessionFixture } from './context.js'

// A cold chromium launch is paid by the first test; every browser test carries its own budget.
const TIMEOUT = 30_000

let fixture: SessionFixture
let artifacts: string
let sessions: BrowserSessionHelper

beforeAll(async () => {
  fixture = serveSessionFixture()
  artifacts = await mkdtemp(join(tmpdir(), 'test-ui-session-'))
  sessions = createBrowserSessionHelper({ artifactsDir: artifacts })
})

afterAll(async () => {
  await sessions.closeAll()
  await browserHelper.closeBrowser()
  await fixture.stop()
  await rm(artifacts, { recursive: true, force: true })
})

/** Run `drive` on a fresh session at the fixture's home page, and close it whatever happens. */
const withSession = async (drive: (session: BrowserSession) => Promise<void>, helper = sessions): Promise<void> => {
  const session = await helper.open({ baseUrl: fixture.baseUrl, url: '/' })
  try {
    await drive(session)
  } finally {
    await session.close()
  }
}

const refOf = (snapshot: BrowserSnapshot | undefined, line: RegExp): string => {
  const ref = snapshot?.yaml.split('\n').find(item => line.test(item))?.match(/\[ref=([a-z0-9]+)\]/)?.[1]
  if (ref == null) throw new Error(`no ref for ${line} in:\n${snapshot?.yaml}`)

  return ref
}

describe('browser session', () => {
  test('opens with a fixed viewport, locale, timezone and reduced motion', async () => {
    await withSession(async session => {
      expect((await session.evaluate('innerWidth')).value).toBe('1280')
      expect((await session.evaluate('innerHeight')).value).toBe('800')
      expect((await session.evaluate('navigator.language')).value).toBe('"en-US"')
      expect((await session.evaluate('Intl.DateTimeFormat().resolvedOptions().timeZone')).value).toBe('"UTC"')
      expect((await session.evaluate("matchMedia('(prefers-reduced-motion: reduce)').matches")).value).toBe('true')
    })
  }, TIMEOUT)

  test('resolves snapshot refs and clicks them; a stale ref asks for a new snapshot', async () => {
    await withSession(async session => {
      const snapshot = await session.snapshot()
      expect(snapshot.url).toBe(`${fixture.baseUrl}/`)
      expect(snapshot.title).toBe('Session fixture')
      expect(snapshot.truncated).toBe(false)

      const clicked = await session.click({ ref: refOf(snapshot, /button "Say hello"/) })
      expect(clicked.ok).toBe(true)
      expect(clicked.snapshot?.yaml).toContain('Hello, world')

      const stale = await session.click({ ref: 'e9999' })
      expect(stale.ok).toBe(false)
      expect(stale.error).toContain('take a new snapshot')
    })
  }, TIMEOUT)

  test('fills a labelled form, selects, checks and submits', async () => {
    await withSession(async session => {
      const filled = await session.fillForm([
        { target: { label: 'Email' }, value: 'ada@example.test' },
        { target: { label: 'Name' }, value: 'Ada' },
        { target: { label: 'Plan' }, value: ['Pro'] },
        { target: { role: 'checkbox', name: 'I agree' }, value: true },
      ])
      expect(filled.ok).toBe(true)
      expect((await session.click({ role: 'button', name: 'Submit' })).ok).toBe(true)
      const thanked = await session.waitFor({ text: 'Thanks, Ada' })
      expect(thanked.ok).toBe(true)
      expect(thanked.snapshot?.yaml).toContain('Thanks, Ada (pro, agreed)')
      expect((await session.evaluate("document.getElementById('email').value")).value).toBe('"ada@example.test"')

      expect((await session.select({ label: 'Plan' }, ['free'])).ok).toBe(true)
      expect((await session.check({ role: 'checkbox', name: 'I agree' }, false)).ok).toBe(true)
      const typed = await session.type({ label: 'Name' }, 'Grace', { submit: true })
      expect(typed.ok).toBe(true)
      expect((await session.waitFor({ text: 'Thanks, Grace (free)' })).ok).toBe(true)

      const form = await session.snapshot({ target: { role: 'form', name: 'Sign up' } })
      expect(form.yaml.startsWith('- form "Sign up"')).toBe(true)
      expect(form.yaml).not.toContain('Session fixture')
    })
  }, TIMEOUT)

  test('addresses elements by role and name, within a region, and refuses markup', async () => {
    await withSession(async session => {
      const moved = await session.click({ role: 'link', name: 'Second page' })
      expect(moved.ok).toBe(true)
      expect(moved.url).toBe(`${fixture.baseUrl}/second`)
      expect(moved.snapshot?.yaml).toContain('heading "Second page"')
      const back = await session.back()
      expect(back.url).toBe(`${fixture.baseUrl}/`)

      const inside = await session.click({ role: 'button', name: 'Say hello', within: { role: 'region', name: 'Greeting' } })
      expect(inside.ok).toBe(true)
      expect((await session.hover({ role: 'button', name: 'Load data' })).ok).toBe(true)
      expect((await session.press('Tab')).ok).toBe(true)

      const twice = await session.click({ role: 'button', name: 'Delete' })
      expect(twice.ok).toBe(false)
      expect(twice.error).toContain('matches 2 elements')

      const css = await session.click({ selector: '.icon-close' } as unknown as BrowserTarget)
      expect(css.ok).toBe(false)
      expect(css.error).toContain('"selector" is not accepted')

      const local = await session.navigate('file:///etc/hostname')
      expect(local.ok).toBe(false)
      expect(local.error).toContain('only http(s)')
    })
  }, TIMEOUT)

  test('captures console and network in bounded lists', async () => {
    await withSession(async session => {
      expect((await session.click({ role: 'button', name: 'Load data' })).ok).toBe(true)
      expect((await session.waitFor({ text: 'Hammer' })).ok).toBe(true)

      const failed = await session.network({ failedOnly: true })
      expect(failed.entries.map(entry => [new URL(entry.url).pathname, entry.status])).toEqual([['/api/missing', 404]])
      const items = await session.network({ urlPattern: '/api/items$' })
      expect(items.entries).toHaveLength(1)
      expect(items.entries[0]).toMatchObject({ method: 'GET', status: 200, resourceType: 'fetch' })

      const errors = await session.console({ level: BrowserConsoleLevel.Error })
      expect(errors.entries.map(entry => entry.text)).toContain('boom: 404')
      expect((await session.console()).entries.map(entry => entry.text)).toContain('loading items')

      const thrown = await session.click({ role: 'button', name: 'Throw' })
      expect(thrown.newConsoleErrors).toBe(1)
      const pageErrors = (await session.console({ level: BrowserConsoleLevel.Error })).entries.filter(entry => entry.kind === 'pageerror')
      expect(pageErrors.map(entry => entry.text)).toEqual(['Error: kaput'])
    })

    const bounded = await sessions.open({ baseUrl: fixture.baseUrl, url: '/', bounds: { consoleEntries: 5, listLimit: 3 } })
    try {
      expect((await bounded.click({ role: 'button', name: 'Log many' })).ok).toBe(true)
      const lines = await bounded.console()
      expect(lines.entries.map(entry => entry.text)).toEqual(['line 27', 'line 28', 'line 29'])
      expect(lines.more).toBe(2)
      expect(lines.dropped).toBe(25)
    } finally {
      await bounded.close()
    }
  }, TIMEOUT)

  test('writes a screenshot file and returns its path', async () => {
    await withSession(async session => {
      const page = await session.screenshot({ name: 'home view' })
      expect(page.path.startsWith(artifacts)).toBe(true)
      expect(page.path.endsWith('-home-view.png')).toBe(true)
      const bytes = await readFile(page.path)
      expect(bytes.length).toBe(page.bytes)
      expect([...bytes.subarray(0, 4)]).toEqual([0x89, 0x50, 0x4e, 0x47])

      const form = await session.screenshot({ target: { role: 'form', name: 'Sign up' } })
      expect(form.path).not.toBe(page.path)
      expect((await readFile(form.path)).length).toBeGreaterThan(0)
    })
  }, TIMEOUT)

  test('reports an interactive element without an accessible name', async () => {
    const session = await sessions.open({ baseUrl: fixture.baseUrl, url: '/', bounds: { actionMs: 1_000 } })
    try {
      const snapshot = await session.snapshot()
      const roles = snapshot.unnamed.map(element => element.role)
      expect(roles).toContain('button')
      expect(roles).toContain('textbox')
      expect(snapshot.unnamed.every(element => element.ref != null)).toBe(true)
      // The page behind an open dialog is aria-hidden: its controls are no app gap.
      expect(roles).not.toContain('link')
      expect(snapshot.unnamed.filter(element => element.role === 'button')).toHaveLength(1)

      const unnamed = await session.click({ role: 'button', name: 'Close' })
      expect(unnamed.ok).toBe(false)
      expect(unnamed.error).toContain('no accessible name')
      expect(unnamed.error).toContain('app gap')
    } finally {
      await session.close()
    }
  }, TIMEOUT)

  test('answers the browser command envelope', async () => {
    const session = await sessions.open({ baseUrl: fixture.baseUrl, url: '/' })
    const clicked = await sessions.act({ session: session.id, action: 'click', args: { target: { role: 'button', name: 'Say hello' } } })
    expect(clicked.ok).toBe(true)
    expect(clicked.session).toBe(session.id)
    expect((clicked.result as { snapshot: BrowserSnapshot }).snapshot.yaml).toContain('Hello, world')

    // Script in the page is no envelope action: what the wire may run is the person's own actions.
    const script = await sessions.act({ session: session.id, action: 'evaluate', args: { expression: '() => document.title' } })
    expect(script.ok).toBe(false)
    expect(script.error).toContain('unknown action "evaluate"')

    const unknown = await sessions.act({ session: session.id, action: 'scroll' })
    expect(unknown.ok).toBe(false)
    expect(unknown.error).toContain('unknown action "scroll"')
    const noTarget = await sessions.act({ session: session.id, action: 'click', args: {} })
    expect(noTarget.ok).toBe(false)
    expect(noTarget.error).toContain('args.target')
    expect((await sessions.act({ session: 'bs-none', action: 'snapshot' })).error).toContain('no browser session')

    expect(sessions.count()).toBe(1)
    const closed = await sessions.act({ session: session.id, action: 'close' })
    expect(closed).toEqual({ session: session.id, ok: true, result: { closed: BrowserCloseReason.Closed } })
    expect(sessions.count()).toBe(0)
    const after = await sessions.act({ session: session.id, action: 'snapshot' })
    expect(after.ok).toBe(false)
    expect(after.error).toContain('is closed')
  }, TIMEOUT)

  test('cuts a long snapshot and a long evaluate result, and stops an evaluate at its deadline', async () => {
    const session = await sessions.open({
      baseUrl: fixture.baseUrl, url: '/big', bounds: { snapshotChars: 2_000, evaluateBytes: 100 },
    })
    try {
      const snapshot = await session.snapshot()
      expect(snapshot.truncated).toBe(true)
      expect(snapshot.yaml.length).toBeLessThanOrEqual(2_000)
      expect(snapshot.chars).toBeGreaterThan(2_000)
      expect(snapshot.yaml).toContain('[truncated]')
      expect(snapshot.yaml).toContain('snapshot a part of the page')

      const long = await session.evaluate("'x'.repeat(1000)")
      expect(long.truncated).toBe(true)
      expect(Buffer.byteLength(long.value)).toBeLessThanOrEqual(100)

      await expect(session.evaluate('new Promise(() => {})', { timeMs: 200 })).rejects.toThrow('longer than 200 ms')
      await expect(session.evaluate('missingName.value')).rejects.toThrow('evaluate failed')
    } finally {
      await session.close()
    }
  }, TIMEOUT)

  test('keeps to the session limits: count, idle, total and the longest wait', async () => {
    const limited = createBrowserSessionHelper({
      artifactsDir: artifacts, limits: { sessions: 2, idleMs: 400, totalMs: 60_000, waitMs: 1_500 },
    })
    const first = await limited.open({ baseUrl: fixture.baseUrl, url: '/' })
    const second = await limited.open({ baseUrl: fixture.baseUrl, url: '/' })
    try {
      await expect(limited.open({ baseUrl: fixture.baseUrl })).rejects.toThrow('at most 2 browser sessions')

      const started = Date.now()
      const waited = await second.waitFor({ text: 'Never shown', timeMs: 60_000 })
      expect(waited.ok).toBe(false)
      expect(waited.error).toContain('waited 1500 ms')
      expect(Date.now() - started).toBeLessThan(10_000)

      expect(await first.whenClosed()).toBe(BrowserCloseReason.Idle)
      const idle = await limited.act({ session: first.id, action: 'snapshot' })
      expect(idle.ok).toBe(false)
      expect(idle.error).toContain('idle for 400 ms')
      expect((await first.console()).entries).toEqual([])

      const third = await limited.open({ baseUrl: fixture.baseUrl })
      expect(limited.count()).toBeLessThanOrEqual(2)
      await third.close()
    } finally {
      await limited.closeAll()
    }

    const brief = createBrowserSessionHelper({ artifactsDir: artifacts, limits: { idleMs: 60_000, totalMs: 500 } })
    const session = await brief.open({ baseUrl: fixture.baseUrl, url: '/' })
    expect(await session.whenClosed()).toBe(BrowserCloseReason.Total)
    expect(session.isClosed()).toBe(true)
    const late = await session.click({ role: 'button', name: 'Say hello' })
    expect(late.ok).toBe(false)
    expect(late.error).toContain('open for its whole 500 ms')
  }, TIMEOUT)

  test('follows a tab the page opens: actions and capture go on there, and back when it closes', async () => {
    const session = await sessions.open({ baseUrl: fixture.baseUrl, url: '/tabs' })
    try {
      const popped = await session.click({ role: 'button', name: 'Pop up' })
      expect(popped).toMatchObject({ ok: true, url: `${fixture.baseUrl}/child`, newTabs: 1, tabs: 2 })
      expect(popped.snapshot?.yaml).toContain('heading "Child"')

      const logged = await session.click({ role: 'button', name: 'Log' })
      expect(logged.newConsoleErrors).toBe(1)
      expect((await session.console({ level: BrowserConsoleLevel.Error })).entries.map(entry => entry.text)).toContain('child says hi')

      const closed = await session.click({ role: 'button', name: 'Close this tab' })
      expect(closed.ok).toBe(true)
      await session.waitFor({ text: 'Tabs' })
      expect(session.isClosed()).toBe(false)
      const back = await session.snapshot()
      expect(back.url).toBe(`${fixture.baseUrl}/tabs`)

      const linked = await session.click({ role: 'link', name: 'Open the second page' })
      expect(linked).toMatchObject({ ok: true, url: `${fixture.baseUrl}/second`, newTabs: 1, tabs: 2 })
      expect(linked.snapshot?.yaml).toContain('heading "Second page"')
    } finally {
      await session.close()
    }
  }, TIMEOUT)

  // Last: it takes the shared browser down under the other specs' feet.
  test('a crashed browser is relaunched: the open session answers it is gone, the next one opens', async () => {
    const helper = createBrowserSessionHelper({ artifactsDir: artifacts })
    try {
      const first = await helper.open({ baseUrl: fixture.baseUrl, url: '/' })
      const crashed = await browserHelper.launchBrowser()
      // What a crash leaves behind: the shared browser disconnected under its sessions.
      await crashed.close()
      expect(await first.whenClosed()).toBe(BrowserCloseReason.Gone)
      const gone = await helper.act({ session: first.id, action: 'snapshot' })
      expect(gone.ok).toBe(false)
      expect(gone.error).toContain('closed or crashed')

      const relaunched = await browserHelper.launchBrowser()
      expect(relaunched).not.toBe(crashed)
      expect(relaunched.isConnected()).toBe(true)
      const next = await helper.open({ baseUrl: fixture.baseUrl, url: '/' })
      expect((await next.snapshot()).title).toBe('Session fixture')
    } finally {
      await helper.closeAll()
    }
  }, TIMEOUT)
})

describe('browser session — upload', () => {
  test('chooses files from the upload folder: a file input by its label, a control that opens the dialog, the envelope', async () => {
    const root = await mkdtemp(join(tmpdir(), 'test-ui-upload-'))
    const outside = await mkdtemp(join(tmpdir(), 'test-ui-outside-'))
    await mkdir(join(root, 'docs'), { recursive: true })
    await writeFile(join(root, 'photo.png'), 'png-bytes')
    await writeFile(join(root, 'docs', 'brief.pdf'), 'pdf')
    await writeFile(join(outside, 'secret.txt'), 'never chosen')
    await symlink(join(outside, 'secret.txt'), join(root, 'escape.txt'))
    const uploads = createBrowserSessionHelper({ artifactsDir: artifacts, uploadRoot: root })
    const chosen = async (session: BrowserSession): Promise<string> =>
      JSON.parse((await session.evaluate("document.getElementById('chosen').textContent")).value) as string
    try {
      await withSession(async session => {
        expect((await session.navigate('/upload')).ok).toBe(true)

        // A file input, by its label: several files, relative to the folder (an absolute path inside it too).
        const direct = await session.upload({ label: 'Attachment' }, ['photo.png', join(root, 'docs', 'brief.pdf')])
        expect(direct.error).toBeUndefined()
        expect(direct.ok).toBe(true)
        expect(await chosen(session)).toBe('photo.png:9,brief.pdf:3')

        // A button that opens the file dialog of a hidden input: the dialog is answered.
        const dialog = await session.upload({ role: 'button', name: 'Attach a photo' }, ['photo.png'])
        expect(dialog.ok).toBe(true)
        expect(await chosen(session)).toBe('via button photo.png')

        // Never a file outside the folder — by `..`, by an absolute path, or by a link out of it.
        for (const file of ['../secret.txt', join(outside, 'secret.txt'), 'escape.txt']) {
          const refused = await session.upload({ label: 'Attachment' }, [file])
          expect(refused.ok).toBe(false)
          expect(refused.error).toMatch(/outside the upload folder|no file/)
          expect(refused.error).not.toContain(root)
        }
        expect((await session.upload({ label: 'Attachment' }, ['missing.png'])).error).toContain('no file "missing.png"')
        expect((await session.upload({ label: 'Attachment' }, ['docs'])).error).toContain('is not a file')
        expect((await session.upload({ label: 'Attachment' }, [])).error).toContain('at least one file')
        // A control that opens no dialog says so.
        expect((await session.upload({ role: 'button', name: 'Does nothing' }, ['photo.png'])).error).toContain('opened no file dialog')

        // The envelope: `files` is a path or a list of them.
        const wire = await uploads.act({ session: session.id, action: 'upload', args: { target: { label: 'Attachment' }, files: 'docs/brief.pdf' } })
        expect(wire.ok).toBe(true)
        expect(await chosen(session)).toBe('brief.pdf:3')
        expect((await uploads.act({ session: session.id, action: 'upload', args: { target: { label: 'Attachment' } } })).error)
          .toContain('args.files')
      }, uploads)

      // A session opened without an upload folder chooses nothing.
      await withSession(async session => {
        await session.navigate('/upload')
        const refused = await session.upload({ label: 'Attachment' }, ['photo.png'])
        expect(refused.ok).toBe(false)
        expect(refused.error).toContain('without an uploadRoot')
      })
    } finally {
      await uploads.closeAll()
      await rm(root, { recursive: true, force: true })
      await rm(outside, { recursive: true, force: true })
    }
  }, TIMEOUT)
})

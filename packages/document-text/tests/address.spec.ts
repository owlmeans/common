import { afterAll, beforeAll, describe, expect, it } from 'bun:test'
import {
  DocumentAddressError, DocumentAddressReason, DocumentKind, DocumentTooLargeError, EmptyDocumentError, EmptyDocumentReason,
  createDocumentTextHelper, documentTextHelper,
} from '../src/index.js'
import { docx, p, pdf } from './fixtures.js'

const SENTENCE = 'The harbour keeps the northern pier open for small ships through the whole winter season. '
const PAGE = '<!doctype html><html><head><title>Winter mooring | Port of Lumen</title><script src="/a.js"></script></head><body>'
  + '<nav><a href="/">Home</a><a href="/tides">Tides</a></nav><main><article><h1>Winter mooring</h1>'
  + `<p>${SENTENCE.repeat(4)}</p><h2>Fees</h2><p>${SENTENCE.repeat(4)}</p></article></main><footer>All rights reserved</footer></body></html>`

let server: ReturnType<typeof Bun.serve>
const at = (path: string): string => `http://127.0.0.1:${server.port}${path}`
const local = createDocumentTextHelper({ network: { allowCidrs: ['127.0.0.1/32'] } })

const refusal = async <T extends Error>(reading: Promise<unknown>): Promise<T> =>
  reading.then(() => { throw new Error('read') }, caught => caught as T)

describe('documentTextHelper.readUrl', () => {
  beforeAll(async () => {
    const report = await docx(p('Harbour report'))
    server = Bun.serve({
      port: 0, hostname: '127.0.0.1',
      fetch: async request => {
        const { pathname } = new URL(request.url)
        if (pathname === '/page') return new Response(PAGE, { headers: { 'content-type': 'text/html; charset=utf-8' } })
        if (pathname === '/moved') return Response.redirect(at('/page'), 302)
        if (pathname === '/inside') return Response.redirect('http://127.0.0.2:1/secret', 302)
        if (pathname === '/tides') return new Response(new Blob([pdf([['Tide table for June']]) as Uint8Array<ArrayBuffer>]), { headers: { 'content-type': 'text/html' } })
        if (pathname === '/file') return new Response(new Blob([report as Uint8Array<ArrayBuffer>]), { headers: { 'content-disposition': 'attachment; filename="report.docx"', 'content-type': 'application/octet-stream' } })
        if (pathname === '/notes.md') return new Response('# Notes\n\nMoor by noon', { headers: { 'content-type': 'text/plain' } })
        if (pathname === '/app') return new Response('<html><body><div id="root"></div><script src="/a.js"></script></body></html>', { headers: { 'content-type': 'text/html' } })
        if (pathname === '/slow') await Bun.sleep(2_000)
        if (pathname === '/big') return new Response('x'.repeat(5_000), { headers: { 'content-type': 'text/plain' } })
        return new Response('nothing here', { status: 404 })
      },
    })
  })
  afterAll(() => server.stop(true))

  it('reduces a page to its main text and follows a redirect', async () => {
    const read = await local.readUrl(at('/moved'))
    expect(read.url).toBe(at('/page'))
    expect(read.kind).toBe(DocumentKind.Html)
    expect(read.text).toContain('## Fees')
    expect(read.text).toContain('northern pier open')
    expect(read.text).not.toContain('All rights reserved')
    expect(read.text).not.toContain('Tides')
    expect(read.title).toContain('Winter mooring')
  })

  it('reads the answer by its real type and its own name', async () => {
    expect(await local.readUrl(at('/tides'))).toMatchObject({ kind: DocumentKind.Pdf, text: 'Tide table for June' })
    expect(await local.readUrl(at('/file'))).toMatchObject({ kind: DocumentKind.Docx, text: 'Harbour report' })
    expect(await local.readUrl(at('/notes.md'))).toMatchObject({ kind: DocumentKind.Markdown, title: 'Notes' })
  })

  it('refuses a private target, also behind a redirect', async () => {
    for (const reading of [documentTextHelper.readUrl(at('/page')), local.readUrl(at('/inside'))]) {
      const error = await refusal<DocumentAddressError>(reading)
      expect(error).toBeInstanceOf(DocumentAddressError)
      expect(error.reason).toBe(DocumentAddressReason.Refused)
    }
  })

  it('says why an address gave nothing', async () => {
    const missing = await refusal<DocumentAddressError>(local.readUrl(at('/gone')))
    expect(missing.reason).toBe(DocumentAddressReason.Status)
    expect(missing.status).toBe(404)
    expect((await refusal<DocumentAddressError>(local.readUrl(at('/slow'), { timeoutMs: 200 }))).reason).toBe(DocumentAddressReason.Timeout)
    expect((await refusal<DocumentAddressError>(local.readUrl('file:///etc/hosts'))).reason).toBe(DocumentAddressReason.Url)
    expect((await refusal<DocumentAddressError>(local.readUrl('http://127.0.0.1:9'))).reason).toBe(DocumentAddressReason.Unreachable)
    expect(await refusal(local.readUrl(at('/big'), { limits: { maxBytes: 1_000 } }))).toBeInstanceOf(DocumentTooLargeError)
    const drawn = await refusal<EmptyDocumentError>(local.readUrl(at('/app')))
    expect(drawn.reason).toBe(EmptyDocumentReason.Scripted)
  })

  it('ends with the caller\'s own reason when the caller stops it', async () => {
    const stop = new AbortController()
    const reading = local.readUrl(at('/slow'), { signal: stop.signal })
    stop.abort(new Error('closed'))
    expect((await refusal<Error>(reading)).message).toBe('closed')
  })
})

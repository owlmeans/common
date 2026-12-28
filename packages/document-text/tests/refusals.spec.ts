import { describe, expect, it } from 'bun:test'
import { ResilientError } from '@owlmeans/error'
import {
  DamagedDocumentError, DocumentFailure, DocumentTextError, DocumentTooLargeError, DocumentWarningKind, EmptyDocumentError,
  EmptyDocumentReason, EncryptedDocumentError, UnsupportedDocumentError, documentTextHelper,
} from '../src/index.js'
import { compound, docx, encode, lockedPdf, odt, p, pdf, png, reviewedDoc, zip } from './fixtures.js'

const refusal = async (reading: Promise<unknown>): Promise<DocumentTextError> => {
  const error = await reading.then(() => null, caught => caught as DocumentTextError)
  expect(error).toBeInstanceOf(DocumentTextError)

  return error!
}

describe('what is not read says why', () => {
  it('an unsupported format, named by its bytes', async () => {
    const error = await refusal(documentTextHelper.read(png(), { name: 'scan.pdf' }))
    expect(error).toBeInstanceOf(UnsupportedDocumentError)
    expect(error.failure).toBe(DocumentFailure.Unsupported)
    expect((error as UnsupportedDocumentError).detected).toBe('png')
    expect(await documentTextHelper.kindOf(png())).toBeNull()
  })

  it('an encrypted pdf, docx, doc and odt', async () => {
    const doc = await reviewedDoc()
    const magic = Buffer.from(doc).indexOf(Buffer.from([0xec, 0xa5, 0xc1, 0x00]))
    doc[magic + 0x0b]! |= 0x01
    const locked = [
      lockedPdf(),
      compound({ EncryptionInfo: encode('info'), EncryptedPackage: encode('package') }),
      doc,
      await odt('<text:p>x</text:p>', { 'META-INF/manifest.xml': '<manifest:file-entry><manifest:encryption-data/></manifest:file-entry>' }),
    ]
    for (const bytes of locked) {
      const error = await refusal(documentTextHelper.read(bytes))
      expect(error).toBeInstanceOf(EncryptedDocumentError)
      expect(error.failure).toBe(DocumentFailure.Encrypted)
    }
  })

  it('a scanned pdf, an empty document and an empty file are three different answers', async () => {
    const reasonOf = async (bytes: Uint8Array, name?: string): Promise<EmptyDocumentReason> => {
      const error = await refusal(documentTextHelper.read(bytes, { name }))
      expect(error).toBeInstanceOf(EmptyDocumentError)
      return (error as EmptyDocumentError).reason
    }
    expect(await reasonOf(pdf([null, null]))).toBe(EmptyDocumentReason.Scanned)
    expect(await reasonOf(pdf([[]]))).toBe(EmptyDocumentReason.NoText)
    expect(await reasonOf(await docx(p('')))).toBe(EmptyDocumentReason.NoText)
    expect(await reasonOf(encode(' \n'), 'a.txt')).toBe(EmptyDocumentReason.NoText)
    expect(await reasonOf(new Uint8Array(0), 'a.txt')).toBe(EmptyDocumentReason.NoBytes)
  })

  it('a file over the size, and a small one that inflates past the cap', async () => {
    const big = await refusal(documentTextHelper.read(encode('x'.repeat(100)), { name: 'a.txt', limits: { maxBytes: 50 } }))
    expect(big).toBeInstanceOf(DocumentTooLargeError)
    const bomb = await docx(p('x'.repeat(3_000_000)))
    expect(bomb.byteLength).toBeLessThan(20_000)
    const inflated = await refusal(documentTextHelper.read(bomb, { limits: { maxExpandedBytes: 1_000_000 } }))
    expect(inflated).toBeInstanceOf(DocumentTooLargeError)
    expect(inflated.failure).toBe(DocumentFailure.TooLarge)
  })

  it('cuts a long text and a long pdf, and says how much', async () => {
    const long = await documentTextHelper.read(encode('word '.repeat(100)), { name: 'a.txt', limits: { maxChars: 50 } })
    expect(long.text.length).toBeLessThanOrEqual(50)
    expect(long.warnings).toEqual([{ kind: DocumentWarningKind.TextCut, count: 499 - long.text.length }])
    const pages = await documentTextHelper.read(pdf([['Tide table one'], ['Tide table two'], ['Tide table three']]), { limits: { maxPages: 2 } })
    expect(pages.text).not.toContain('three')
    expect(pages).toMatchObject({ pages: 3, warnings: [{ kind: DocumentWarningKind.PagesCut, count: 1 }] })
  })

  it('damaged files, without a hang', async () => {
    const looped = compound({ WordDocument: encode('x'), '0Table': encode('y') })
    // The first stream's chain leads back to its own first sector.
    const table = 512 + 512 * (looped.length / 512 - 2)
    new DataView(looped.buffer).setUint32(table + 4, 0, true)
    const cut = await reviewedDoc()
    for (const bytes of [
      encode('%PDF-1.4 garbage'), await zip({ 'word/document.xml': 'x', '[Content_Types].xml': 'x' }).then(bytes => bytes.subarray(0, 120)),
      looped, cut.subarray(0, 3000),
    ]) {
      const error = await refusal(documentTextHelper.read(bytes, { name: 'a.doc' }))
      expect([DocumentFailure.Damaged, DocumentFailure.Unsupported]).toContain(error.failure)
    }
    expect(await refusal(documentTextHelper.read(looped))).toBeInstanceOf(DamagedDocumentError)
  })

  it('survives broken markup in linear time', async () => {
    const started = Date.now()
    const hostile = `${'<!--'.repeat(400_000)}${'<a '.repeat(400_000)}`
    await documentTextHelper.read(await docx(p('Tides') + hostile)).catch(() => undefined)
    await documentTextHelper.read(encode(`{\\rtf1 ${'{\\*'.repeat(300_000)}`)).catch(() => undefined)
    expect(Date.now() - started).toBeLessThan(5_000)
  })

  it('keeps its type, its failure and its reason across the wire', async () => {
    const error = await refusal(documentTextHelper.read(pdf([null])))
    const back = ResilientError.ensure(new Error(ResilientError.marshal(error).message)) as EmptyDocumentError
    expect(back).toBeInstanceOf(EmptyDocumentError)
    expect(back.failure).toBe(DocumentFailure.Empty)
    expect(back.reason).toBe(EmptyDocumentReason.Scanned)
  })

})

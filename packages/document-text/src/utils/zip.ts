import yauzl from 'yauzl'
import type { Entry, ZipFile } from 'yauzl'
import { DamagedDocumentError, DocumentTextError, DocumentTooLargeError } from '../errors.js'
import { ZIP_MAX_ENTRIES } from './zip/consts.local.js'
import type { ZipUtils } from './zip/types.js'

export const createZipUtils = (): ZipUtils => {
  const inflate = async (zip: ZipFile, entry: Entry, left: number): Promise<Uint8Array> => {
    if (entry.uncompressedSize > left) throw new DocumentTooLargeError('expanded')
    if (!entry.canDecodeFileData()) throw new DamagedDocumentError('zip')
    const stream = await zip.openReadStreamPromise(entry)
    const chunks: Buffer[] = []
    let size = 0
    for await (const chunk of stream) {
      size += (chunk as Buffer).length
      if (size > left) {
        stream.destroy()
        throw new DocumentTooLargeError('expanded')
      }
      chunks.push(chunk as Buffer)
    }

    return new Uint8Array(Buffer.concat(chunks))
  }

  const read: ZipUtils['read'] = async (bytes, wanted, maxBytes) => {
    const names = new Set<string>()
    const parts = new Map<string, Uint8Array>()
    let zip: ZipFile | undefined
    try {
      zip = await yauzl.fromBufferPromise(Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength), { lazyEntries: true })
      if (zip.entryCount > ZIP_MAX_ENTRIES) throw new DocumentTooLargeError('entries')
      const opened = zip
      let left = maxBytes
      await new Promise<void>((resolve, reject) => {
        opened.on('error', reject)
        opened.on('end', () => resolve())
        opened.on('entry', (entry: Entry) => {
          names.add(entry.fileName)
          if (!wanted(entry.fileName) || parts.has(entry.fileName)) {
            opened.readEntry()
            return
          }
          inflate(opened, entry, left).then(part => {
            left -= part.byteLength
            parts.set(entry.fileName, part)
            opened.readEntry()
          }, reject)
        })
        opened.readEntry()
      })
    } catch (error) {
      throw error instanceof DocumentTextError ? error : new DamagedDocumentError('zip')
    } finally {
      zip?.close()
    }

    return { names, parts }
  }

  return { read }
}

export const zipUtils = createZipUtils()

import { deflateSync } from 'node:zlib'
import path from 'node:path'
import yazl from 'yazl'

/** Small documents of every format, written by hand — what each test reads is stated beside the bytes. */

export const encode = (text: string): Uint8Array => new TextEncoder().encode(text)

/** A genuine Word 97–2003 file, with a tracked insertion and a tracked removal in it. */
export const reviewedDoc = async (): Promise<Uint8Array> =>
  new Uint8Array(await Bun.file(path.join(import.meta.dir, 'fixtures/reviewed.doc')).arrayBuffer())

export const zip = async (entries: Record<string, string | Uint8Array>): Promise<Uint8Array> => {
  const file = new yazl.ZipFile()
  for (const [name, content] of Object.entries(entries)) file.addBuffer(Buffer.from(content), name)
  file.end()
  const chunks: Buffer[] = []
  for await (const chunk of file.outputStream) chunks.push(chunk as Buffer)

  return new Uint8Array(Buffer.concat(chunks))
}

const escape = (text: string): string => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;')

/** A paragraph of a docx. */
export const p = (text: string, props = '', run = ''): string =>
  `<w:p><w:pPr>${props}</w:pPr><w:r><w:rPr>${run}</w:rPr><w:t xml:space="preserve">${escape(text)}</w:t></w:r></w:p>`

const CONTENT_TYPES = '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
  + '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>'

export const docx = async (body: string, parts: Record<string, string> = {}): Promise<Uint8Array> => zip({
  '[Content_Types].xml': CONTENT_TYPES,
  'word/document.xml': `<?xml version="1.0"?><w:document xmlns:w="w"><w:body>${body}</w:body></w:document>`,
  ...parts,
})

export const odt = async (body: string, parts: Record<string, string> = {}): Promise<Uint8Array> => zip({
  mimetype: 'application/vnd.oasis.opendocument.text',
  'content.xml': `<?xml version="1.0"?><office:document-content><office:body><office:text>${body}</office:text></office:body></office:document-content>`,
  ...parts,
})

/** A pdf from its numbered objects; the first is the catalogue. */
const pdfOf = (objects: (string | Uint8Array)[], trailer = ''): Uint8Array => {
  const chunks: Buffer[] = [Buffer.from('%PDF-1.4\n')]
  const offsets: number[] = []
  let size = chunks[0]!.length
  const push = (chunk: Buffer): void => {
    chunks.push(chunk)
    size += chunk.length
  }
  objects.forEach((object, at) => {
    offsets.push(size)
    push(Buffer.from(`${at + 1} 0 obj\n`))
    push(Buffer.from(object))
    push(Buffer.from('\nendobj\n'))
  })
  const start = size
  push(Buffer.from(`xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map(at => `${String(at).padStart(10, '0')} 00000 n \n`).join('')}`
    + `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R ${trailer} >>\nstartxref\n${start}\n%%EOF\n`))

  return new Uint8Array(Buffer.concat(chunks))
}

const stream = (dictionary: string, data: Uint8Array): Uint8Array =>
  new Uint8Array(Buffer.concat([Buffer.from(`<< ${dictionary} /Length ${data.length} >>\nstream\n`), data, Buffer.from('\nendstream')]))

/** What one page shows: lines of text, or `null` for a scanned picture over the whole page. */
export type PdfPageContent = string[] | null

export const pdf = (pages: PdfPageContent[], { title, trailer = '' }: { title?: string, trailer?: string } = {}): Uint8Array => {
  const first = 5
  const kids = pages.map((_, at) => `${first + at * 2} 0 R`).join(' ')
  const image = stream('/Type /XObject /Subtype /Image /Width 2 /Height 2 /ColorSpace /DeviceGray /BitsPerComponent 8 /Filter /FlateDecode',
    deflateSync(Buffer.from([0, 90, 180, 255])))
  const objects: (string | Uint8Array)[] = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    `<< /Type /Pages /Kids [${kids}] /Count ${pages.length} >>`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    image,
    ...pages.flatMap((page, at) => [
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents ${first + at * 2 + 1} 0 R`
        + ' /Resources << /Font << /F1 3 0 R >> /XObject << /Im1 4 0 R >> >> >>',
      stream('', Buffer.from(page == null
        ? 'q 595 0 0 842 0 0 cm /Im1 Do Q'
        : `BT /F1 12 Tf 60 780 Td 16 TL ${page.map(line => `(${line.replace(/[()\\]/g, '\\$&')}) Tj T*`).join(' ')} ET`)),
    ]),
    ...(title != null ? [`<< /Title (${title}) >>`] : []),
  ]

  return pdfOf(objects, `${title != null ? `/Info ${objects.length} 0 R` : ''} ${trailer}`)
}

/** A pdf whose password is not the empty one. */
export const lockedPdf = (): Uint8Array => pdf([['Locked words']], {
  trailer: `/ID [<${'ab'.repeat(16)}> <${'ab'.repeat(16)}>] /Encrypt << /Filter /Standard /V 1 /R 2 /P -4 /O <${'11'.repeat(32)}> /U <${'22'.repeat(32)}> >>`,
})

/** A compound file whose root holds the named streams, each in sectors of its own. */
export const compound = (streams: Record<string, Uint8Array>): Uint8Array => {
  const SECTOR = 512
  const END = 0xfffffffe
  const table: number[] = []
  const body: Buffer[] = []
  const sectors = (data: Buffer): number => {
    const start = body.length
    const count = Math.ceil(data.length / SECTOR)
    for (let at = 0; at < count; at++) {
      const sector = Buffer.alloc(SECTOR)
      data.copy(sector, 0, at * SECTOR, (at + 1) * SECTOR)
      body.push(sector)
      table[start + at] = at === count - 1 ? END : start + at + 1
    }

    return start
  }
  const entry = (name: string, type: number, child: number, right: number, start: number, size: number): Buffer => {
    const bytes = Buffer.alloc(128)
    bytes.write(name, 0, 'utf16le')
    bytes.writeUInt16LE((name.length + 1) * 2, 64)
    bytes[66] = type
    bytes[67] = 1
    bytes.writeUInt32LE(0xffffffff, 68)
    bytes.writeUInt32LE(right >>> 0, 72)
    bytes.writeUInt32LE(child >>> 0, 76)
    bytes.writeUInt32LE(start >>> 0, 116)
    bytes.writeUInt32LE(size, 120)

    return bytes
  }
  const names = Object.keys(streams)
  const entries = names.map((name, at) => {
    const data = Buffer.concat([Buffer.from(streams[name]!), Buffer.alloc(Math.max(0, 4096 - streams[name]!.length))])

    return entry(name, 2, -1, at === names.length - 1 ? -1 : at + 2, sectors(data), data.length)
  })
  const directory = sectors(Buffer.concat([entry('Root Entry', 5, names.length > 0 ? 1 : -1, -1, END, 0), ...entries]))
  const tableSector = body.length
  table[tableSector] = 0xfffffffd
  const tableBytes = Buffer.alloc(SECTOR, 0xff)
  table.forEach((next, at) => tableBytes.writeUInt32LE(next >>> 0, at * 4))
  body.push(tableBytes)

  const header = Buffer.alloc(SECTOR)
  Buffer.from('d0cf11e0a1b11ae1', 'hex').copy(header)
  header.writeUInt16LE(0x3e, 24)
  header.writeUInt16LE(3, 26)
  header.writeUInt16LE(0xfffe, 28)
  header.writeUInt16LE(9, 30)
  header.writeUInt16LE(6, 32)
  header.writeUInt32LE(1, 44)
  header.writeUInt32LE(directory, 48)
  header.writeUInt32LE(4096, 56)
  header.writeUInt32LE(END, 60)
  header.writeUInt32LE(END, 68)
  header.fill(0xff, 76)
  header.writeUInt32LE(tableSector, 76)

  return new Uint8Array(Buffer.concat([header, ...body]))
}

/** A png's first bytes — a file that is no document. */
export const png = (): Uint8Array => new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d, 0x49, 0x48, 0x44, 0x52, 0, 0, 0, 1, 0, 0, 0, 1, 8, 6, 0, 0, 0,
])

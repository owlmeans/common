import { FileKind, fileInspector } from '@owlmeans/file-inspector'
import { DOCUMENT_EXTENSIONS, DOCUMENT_MIMES, DocumentKind } from './consts.js'
import type { FormatHelper } from './format/types.js'
import { DOC_MAIN_STREAM, ENCRYPTED_PACKAGE_STREAM } from './readers/doc/consts.local.js'
import { RTF_SIGNATURE } from './readers/rtf/consts.local.js'
import { cfbUtils } from './utils/cfb.js'

export const createFormatHelper = (): FormatHelper => {
  const kindOfExtension = (ext: string | undefined): DocumentKind | null => ext == null ? null
    : Object.values(DocumentKind).find(kind => DOCUMENT_EXTENSIONS[kind].includes(ext)) ?? null

  const extensionOf = (name: string | undefined): string | undefined => /\.([a-z0-9]{1,10})$/i.exec(name?.trim() ?? '')?.[1]?.toLowerCase()

  const charsetOf: FormatHelper['charsetOf'] = mime => /charset\s*=\s*"?([\w-]+)/i.exec(mime ?? '')?.[1]

  /** Markdown and plain text are the same bytes: the name or the media type says which. */
  const textKind = (name: string | undefined, mime: string | undefined): DocumentKind =>
    kindOfExtension(extensionOf(name)) === DocumentKind.Markdown || mime?.toLowerCase().startsWith(DOCUMENT_MIMES[DocumentKind.Markdown]) === true
      ? DocumentKind.Markdown
      : DocumentKind.Text

  const of: FormatHelper['of'] = async (bytes, { name, mime } = {}) => {
    if (cfbUtils.matches(bytes)) {
      const { names } = cfbUtils.open(bytes)
      if (names.has(ENCRYPTED_PACKAGE_STREAM)) return { kind: DocumentKind.Docx, locked: true }
      if (names.has(DOC_MAIN_STREAM)) return { kind: DocumentKind.Doc, locked: false }
    }
    if (Buffer.from(bytes.subarray(0, RTF_SIGNATURE.length)).toString('latin1') === RTF_SIGNATURE) {
      return { kind: DocumentKind.Rtf, locked: false }
    }

    const { detected, details } = await fileInspector.inspect(bytes, { name, mime }, { complete: true })
    const ext = detected?.ext
    if (detected?.method === 'signature') {
      const kind = kindOfExtension(ext)
      return { kind, locked: false, ...(ext != null ? { detected: ext } : {}) }
    }
    if (detected?.kind === FileKind.Html) return { kind: DocumentKind.Html, locked: false, detected: 'html' }
    if (detected != null && details.encoding !== 'binary') return { kind: textKind(name, mime), locked: false, detected: ext }

    // Bytes in an old encoding are text only when the file says it is one.
    const claimed = kindOfExtension(extensionOf(name)) ?? (mime?.toLowerCase().startsWith('text/') === true ? DocumentKind.Text : null)
    const textual = claimed === DocumentKind.Html || claimed === DocumentKind.Text || claimed === DocumentKind.Markdown
    if (!textual || bytes.includes(0)) return { kind: null, locked: false, ...(ext != null ? { detected: ext } : {}) }

    return { kind: mime?.toLowerCase().startsWith('text/html') === true ? DocumentKind.Html : claimed, locked: false }
  }

  return { of, charsetOf }
}

export const formatHelper = createFormatHelper()

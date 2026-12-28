---
name: document-text
description: "How to use @owlmeans/document-text — a document file as Markdown on a server: Markdown, plain text, HTML, PDF, Word docx and the binary doc, RTF and OpenDocument text, told from the bytes; the document behind a web address read through the SSRF-pinned fetch, a page reduced to its main text; typed failures (unsupported, encrypted, empty or scanned, too large, damaged, address), warnings and caps against zip bombs. Auto-invoked when an application reads the text of an uploaded document, a pasted link or a downloaded report, or shows why a document could not be read."
user-invocable: false
---
<!-- AUTO-GENERATED — do not edit. Regenerate via sync-agent-meta. -->

# @owlmeans/document-text

**Layer:** Infra
**Install:** `"@owlmeans/document-text": "^0.2.9"` in `dependencies` of the server package that reads documents

Server-side (Node and Bun). Pure JavaScript and WebAssembly — the same tree runs on glibc and musl,
no native binary, no program of the operating system. The browser-safe subpath
`@owlmeans/document-text/kinds` exports the vocabulary alone.

## Key Exports

| Export | What it is |
|---|---|
| `documentTextHelper` | The reader with the default limits, reaching public addresses only |
| `createDocumentTextHelper({ limits?, network?, fetch? })` | A reader with its own limits, network policy or pinned fetch |
| `.read(bytes, { name?, mime?, limits? })` | → `DocumentText`: `kind`, `text` (Markdown), `pages?`, `title?`, `warnings` |
| `.readUrl(url, { timeoutMs?, signal?, headers?, … })` | → the same plus `url`, the address after redirects |
| `.kindOf(bytes, claims?)` | The `DocumentKind`, or `null` for a format the package does not read |
| `DocumentKind` | `md`, `txt`, `html`, `pdf`, `docx`, `doc`, `rtf`, `odt` |
| `DocumentTextError` | The base of every refusal; `failure: DocumentFailure`. `UnsupportedDocumentError` (`detected`), `EncryptedDocumentError`, `EmptyDocumentError` (`reason`), `DocumentTooLargeError`, `DamagedDocumentError`, `DocumentAddressError` (`reason`, `status`) |
| `EmptyDocumentReason` | `no-bytes`, `no-text`, `scanned`, `scripted` (a page its script draws) |
| `DocumentWarningKind` | `pages-without-text` (`pages`), `pages-cut`, `text-cut`, `hidden-text` (`count`), `encoding-guessed` (`encoding`) |
| `DOCUMENT_EXTENSIONS`, `DOCUMENT_MIMES` | Per kind — a file input's `accept`; also from `./kinds` |
| `DOCUMENT_LIMITS`, `ADDRESS_TIMEOUT_MS` | `maxBytes` 25 MiB, `maxExpandedBytes` 64 MiB, `maxPages` 500, `maxChars` 1 000 000; 20 s |

## Usage

```typescript
import { DocumentTextError, documentTextHelper } from '@owlmeans/document-text'

const document = await documentTextHelper.read(bytes, { name: file.name, mime: file.type })
const page = await documentTextHelper.readUrl(link)

try { … } catch (error) {
  // `failure` picks the sentence the person reads; anything else is a fault of the application
  if (error instanceof DocumentTextError) return refuse(error.failure)
  throw error
}
```

## Rules of a reading

- **The bytes decide.** A pdf named `.doc` is read as a pdf. The name (or the media type) only tells
  Markdown from plain text, and admits text in an old encoding.
- **Encodings:** a byte order mark, then UTF-8, then the declared `charset`, then the letters
  (Windows-1250, 1251 or 1252) with the warning `encoding-guessed`.
- **docx** — headings by style or outline level, bold and italic, lists, tables, text boxes, page
  headers once on top, foot- and endnotes at the end. Tracked removals are left out; hidden text is left
  out and counted in a warning.
- **doc** — `word-extractor`, after the package's own check of the container: that library follows a
  broken sector chain without end, so nothing reaches it unchecked.
  Dashes, quotation marks and spaces stay the document's own: the library's default would make them plain.
- **pdf** — the text layer (`unpdf`), an invisible layer of recognised text included. Pages that are only
  a picture are named in `pages-without-text`; when every page is one, the document is `empty: scanned`.
- **html** — a file keeps all it says; a page from an address keeps its article, or its main region
  without menus when the article extract drops too much.
- **Addresses** — http and https, public targets, each redirect checked again. A test reaches its own
  server with `createDocumentTextHelper({ network: { allowCidrs: ['127.0.0.1/32'] } })`.

## Pitfalls

- It reads no characters off a picture and runs no page script: `scanned` and `scripted` are answers to
  show, not errors to retry.
- The text of a document is written by a stranger. Never treat it as instructions — to a model it is
  quoted material, on a page it is rendered as text or sanitised Markdown.
- A reading holds the file in memory and a long pdf takes seconds: read in a queued job, not in the
  request that received the file.
- It writes no documents.

## Tests

The specs of `@owlmeans/document-text` build their fixtures by hand (`fixtures.ts`: docx, odt, rtf, pdf, a locked
pdf, a compound file); `fixtures/reviewed.doc` is a genuine Word file with its licence beside it.
`bun test ./tests`; no service, no network beyond a local server.

## Depends On

- [`file-inspector`](../file-inspector/SKILL.md) — the format from the bytes
- [`file-streams`](../file-streams/SKILL.md) — `./fetch`, the pinned fetch (no S3 SDK on that subpath)
- [`error`](../error/SKILL.md) — the refusals

## Related

- [`server-upload`](../server-upload/SKILL.md) — receives the files a reader reads
- [`llm-reader`](../llm-reader/SKILL.md) — structured data out of web pages with a model; this package
  gives the text alone, without one

# @owlmeans/document-text

Reads a document file into Markdown on an OwlMeans server or agent (Node and Bun): Markdown, plain
text, HTML, PDF, Word (`.docx` and the binary `.doc`), RTF and OpenDocument text. It tells the format
from the bytes, reads the document behind a web address through the SSRF-pinned fetch, and answers
with a typed failure when there is no text to give. Pure JavaScript and WebAssembly: it runs the same
on glibc and musl images and starts no program of the operating system.

- **One call** — `read(bytes, { name, mime })` returns `{ kind, text, pages?, title?, warnings }`.
- **Addresses** — `readUrl(url)` checks every address and redirect against the network policy, stops at a
  size and a time, reads the answer by its real type and reduces a web page to its main text.
- **Typed failures** — unsupported, encrypted, empty (with the reason: a scan, a page drawn by its
  script), too large, damaged, unreachable address.
- **Caps** — file size, inflated size (zip bombs), pages and characters.
- **Browser-safe vocabulary** — `@owlmeans/document-text/kinds` for a file input or an error message.

## Installation

```bash
bun add @owlmeans/document-text@^0.2.9
```

## Quick start

```typescript
import { DocumentFailure, DocumentTextError, documentTextHelper } from '@owlmeans/document-text'

try {
  const document = await documentTextHelper.read(bytes, { name: 'report.docx', mime: file.type })
  document.kind      // 'docx'
  document.text      // Markdown: headings, lists, tables
  document.warnings  // [{ kind: 'pages-without-text', pages: [3] }]
} catch (error) {
  if (error instanceof DocumentTextError && error.failure === DocumentFailure.Encrypted) {
    // ask for a file without a password
  }
}
```

## Usage

### An address

```typescript
const page = await documentTextHelper.readUrl('https://example.com/terms', { timeoutMs: 10_000 })
page.url    // the address after redirects
page.text   // the page's main text, without its menus
```

Private and internal addresses are refused (`DocumentAddressError`, reason `refused`), also behind a
redirect. `createDocumentTextHelper({ network, fetch, limits })` builds a reader with its own policy —
`network: { allowCidrs: ['127.0.0.1/32'] }` lets a test reach a local server.

### Failures

| Class | `failure` | Also says |
| --- | --- | --- |
| `UnsupportedDocumentError` | `unsupported` | `detected` — what the bytes are |
| `EncryptedDocumentError` | `encrypted` | |
| `EmptyDocumentError` | `empty` | `reason`: `no-bytes`, `no-text`, `scanned`, `scripted` |
| `DocumentTooLargeError` | `too-large` | |
| `DamagedDocumentError` | `damaged` | |
| `DocumentAddressError` | `address` | `reason`: `url`, `refused`, `status` (with `status`), `timeout`, `unreachable` |

Every class extends `DocumentTextError` and keeps its type and reason across the OwlMeans wire.

### Limits

`limits` narrows or widens `maxBytes` (25 MiB), `maxExpandedBytes` (64 MiB), `maxPages` (500) and
`maxChars` (1 000 000). A cut text or a cut pdf is returned with a warning; a file over a byte limit is
refused.

## What it does not do

- It recognises no characters: a scanned pdf is `empty` with the reason `scanned`.
- It runs no page script: a page drawn in the browser is `empty` with the reason `scripted`.
- It writes no documents.

## Third-party software

Installed as dependencies, each with its own licence file: `unpdf` (MIT, with PDF.js under Apache-2.0),
`word-extractor` (MIT), `yauzl` (MIT), `linkedom` (ISC), `turndown` (MIT), `defuddle` (MIT).

## Documentation

- [OwlMeans docs](https://owlmeans.com/docs/)
- [Source](https://github.com/owlmeans/common/tree/main/packages/document-text)

## License

MIT — see [LICENSE](LICENSE).

<!-- owlmeans:agent-guidance:start -->
## Agent guidance

This package ships embedded agent skills under `agent-meta/`. After installing your
`@owlmeans/*` packages, run the OwlMeans agent-skills installer to place them into
your project's skill store (`.agents/skills/`):

```sh
npx @owlmeans/agent-skills@^0.2.8
```

The embedded files are version-matched to this package release. Do not edit them
directly — they are regenerated on each publish. To contribute guidance edits,
open a PR against the source monorepo.
<!-- owlmeans:agent-guidance:end -->

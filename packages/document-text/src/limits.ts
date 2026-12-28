import type { DocumentLimits } from './types.js'

/** What one read may cost. A caller narrows or widens each by itself. */
export const DOCUMENT_LIMITS: Readonly<DocumentLimits> = Object.freeze({
  maxBytes: 25 * 1024 * 1024,
  maxExpandedBytes: 64 * 1024 * 1024,
  maxPages: 500,
  maxChars: 1_000_000,
})

/** How long one address may take, from the request to the last byte. */
export const ADDRESS_TIMEOUT_MS = 20_000

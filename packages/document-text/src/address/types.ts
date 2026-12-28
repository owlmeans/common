import type { DocumentUrlOptions } from '../types.js'

/** What an address answered. */
export interface AddressAnswer {
  bytes: Uint8Array
  /** The address after redirects. */
  url: string
  /** The name the answer or the address gives the file. */
  name?: string
  mime?: string
}

/** Downloads one address through the pinned fetch, within a size and a time. */
export interface AddressReader {
  /** Throws a `DocumentAddressError`, or a `DocumentTooLargeError` past `maxBytes`. */
  read: (url: string | URL, options: DocumentUrlOptions & { maxBytes: number }) => Promise<AddressAnswer>
}

/** The parts read out of a packed document. */
export interface ZipParts {
  /** Every entry's name, read or not. */
  names: ReadonlySet<string>
  /** The wanted entries that exist, by name. */
  parts: ReadonlyMap<string, Uint8Array>
}

/**
 * Named entries out of a zip held in memory — what an office document is. Bounded by what comes OUT:
 * an entry declared or found larger than what is left of `maxBytes` is a `DocumentTooLargeError`.
 */
export interface ZipUtils {
  /** Throws a `DamagedDocumentError` when the bytes are not a readable zip. */
  read: (bytes: Uint8Array, wanted: (name: string) => boolean, maxBytes: number) => Promise<ZipParts>
}

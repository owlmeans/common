/** The streams of a compound file, read from its root storage. */
export interface CfbStreams {
  /** The names of the root's own streams and storages. */
  names: ReadonlySet<string>
  /** The first `max` bytes of a root stream, its whole chain checked; `undefined` when there is none. */
  head: (name: string, max: number) => Uint8Array | undefined
}

/**
 * The container a binary Word file is. Opening it CHECKS the directory, and reading a stream checks the
 * stream: every sector chain ends, and every sector and directory entry it names exists and is used once.
 * A stream that passes can be walked by any reader in time proportional to its size; anything else is a
 * `DamagedDocumentError`.
 */
export interface CfbUtils {
  /** Whether the bytes open as a compound file. */
  matches: (bytes: Uint8Array) => boolean
  open: (bytes: Uint8Array) => CfbStreams
}

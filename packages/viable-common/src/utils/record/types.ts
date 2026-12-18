/** The one reading of untrusted data this package's readers share: a value read back from a store, a file or the wire. */
export interface RecordUtils {
  /** Whether a value is a plain object — not `null`, not an array. */
  isRecord: (value: unknown) => value is Record<string, unknown>
}

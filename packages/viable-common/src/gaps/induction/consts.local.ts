/** FNV-1a's 32-bit offset basis and prime — a "did it change" digest, never an authenticity check. */
export const FNV_OFFSET = 0x811c9dc5
export const FNV_PRIME = 0x01000193

/** What joins a gap's note and its proposed fix before they are digested. */
export const DIGEST_JOIN = '\u0000'

/** What joins a flow and an induced criterion's id: `F2.G3`. */
export const FLOW_SEPARATOR = '.'

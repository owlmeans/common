export const CFB_SIGNATURE: readonly number[] = Object.freeze([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])

export const CFB_HEADER_BYTES = 512
export const CFB_ENTRY_BYTES = 128
export const CFB_MINI_SECTOR_BYTES = 64

/** The sector sizes the format knows, as powers of two. */
export const CFB_SECTOR_SHIFTS: readonly number[] = Object.freeze([9, 12])
export const CFB_MINI_SECTOR_SHIFT = 6

/** How many table sectors the header lists itself; the rest hang off a chain of their own. */
export const CFB_HEADER_TABLE_SECTORS = 109

/** Sector numbers above this are marks (free, end of chain), not sectors. */
export const CFB_LAST_SECTOR = 0xfffffffa
export const CFB_NO_ENTRY = 0xffffffff

export const CFB_STORAGE = 1
export const CFB_STREAM = 2
export const CFB_ROOT = 5

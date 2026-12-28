/** What a document address is asked for: a page or any of the formats read. */
export const ADDRESS_ACCEPT = 'text/html,application/xhtml+xml,application/pdf,text/plain,text/markdown,application/msword,*/*;q=0.8'

/** The schemes an address may have. */
export const ADDRESS_SCHEMES: readonly string[] = Object.freeze(['http:', 'https:'])

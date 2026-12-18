/** The source files whose imports the reference rule reads. */
export const SOURCE_FILE = /\.(?:[cm]?[jt]sx?)$/

/**
 * The characters after which a `/` opens a regular expression literal rather than a division — an operator or an
 * opening bracket, never the end of an operand. Read while comments are taken out, so a `/*` inside a regex is no comment.
 */
export const REGEX_PRECEDERS: readonly string[] = Object.freeze([
  '(', ',', '=', ':', '[', '!', '&', '|', '?', '{', '}', ';', '+', '-', '*', '%', '<', '>', '~', '^',
])

/** `import … from 'x'`, `import 'x'`, `export … from 'x'` — the specifier is the first group. */
export const STATIC_IMPORT = /\b(?:import|export)\s+(?:type\s+)?(?:[^'"`;]*?\s+from\s+)?['"]([^'"\n]+)['"]/g

/** `import('x')`, `require('x')` — the specifier is the first group. */
export const DYNAMIC_IMPORT = /\b(?:import|require)\s*\(\s*['"]([^'"\n]+)['"]\s*\)/g

/** A workspace package's manifest, by path: `<dir>/<package>/package.json`. */
export const PACKAGE_MANIFEST = /^[^/]+\/[^/]+\/package\.json$/

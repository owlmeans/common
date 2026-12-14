/** The source files whose imports the reference rule reads. */
export const SOURCE_FILE = /\.(?:[cm]?[jt]sx?)$/

/** Block comments, removed before imports are read — prose mentioning an import is no import. */
export const BLOCK_COMMENT = /\/\*[\s\S]*?\*\//g

/** Line comments (not the `//` of a URL in a string), removed before imports are read. */
export const LINE_COMMENT = /(^|[^:'"`\\])\/\/[^\n]*/g

/** `import … from 'x'`, `import 'x'`, `export … from 'x'` — the specifier is the first group. */
export const STATIC_IMPORT = /\b(?:import|export)\s+(?:type\s+)?(?:[^'"`;]*?\s+from\s+)?['"]([^'"\n]+)['"]/g

/** `import('x')`, `require('x')` — the specifier is the first group. */
export const DYNAMIC_IMPORT = /\b(?:import|require)\s*\(\s*['"]([^'"\n]+)['"]\s*\)/g

/** A workspace package's manifest, by path: `<dir>/<package>/package.json`. */
export const PACKAGE_MANIFEST = /^[^/]+\/[^/]+\/package\.json$/

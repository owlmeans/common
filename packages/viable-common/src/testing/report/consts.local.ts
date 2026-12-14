/** A terminal colour sequence: stripped before the log is read. */
// eslint-disable-next-line no-control-regex
export const ANSI_SEQUENCE = /\x1b\[[0-9;]*[A-Za-z]/g

/** A file header bun prints before a file's output: the path, a colon, nothing else. */
export const LOG_FILE_HEADER = /^(\S.*\.(?:[cm]?[jt]sx?)):$/

/** The heading of bun's block for an error thrown outside any test. */
export const LOG_UNHANDLED_HEADING = '# Unhandled error between tests'

/** The rules fencing that block. */
export const LOG_RULE = /^-{3,}$/

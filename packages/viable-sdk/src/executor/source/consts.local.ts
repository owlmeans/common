import { SlotCommandType, SlotFileCommand, slotCommandHelper } from '@owlmeans/viable-common'

/** How long a search looks, ms: it ends early enough to answer what it found before the command's own deadline. */
export const SEARCH_TIME_MS = slotCommandHelper.commandDeadline(SlotCommandType.Files, SlotFileCommand.SearchSources) - 15_000

/** Files read, or hashed, at once. */
export const SOURCE_READ_AHEAD = 16

/** A literal query up to this long is matched in this process: its cost grows with its length and the text's, no faster. */
export const PLAIN_QUERY_CHARS = 200

/** How long a pattern may take over one file, ms. */
export const PATTERN_TIME_MS = 3_000

/** Files a pattern may fail to decide before the search gives up on it. */
export const PATTERN_STRIKES = 3

/** How long the process that runs the patterns may take to start, ms. */
export const PROBE_START_MS = 10_000

/** The kernel ends the process after this much processor time, should nothing be left to kill it. */
export const PROBE_CPU_SECONDS = 60

/**
 * What the process that runs the patterns executes, under Node or Bun: a line of JSON in
 * (`PatternQuestion`), a line of JSON out (the matching indexes, `null` for undecided). It is a text,
 * so a host may bundle this module.
 *
 * Bun gives up on a pattern after a fixed number of steps and says "no match". A "no" that took this
 * long is asked again, against the processor's clock, and is then undecided.
 */
export const PROBE_PROGRAM = `
const gives = typeof Bun !== 'undefined', slow = 50
let held = []
const answer = ({ source, flags, lines }) => {
  let pattern
  try { pattern = new RegExp(source, flags) } catch { return [] }
  const found = []
  for (let index = 0; index < lines.length; index++) {
    const at = performance.now()
    let matched = pattern.test(lines[index])
    if (!matched && gives && performance.now() - at > slow) {
      const used = process.cpuUsage()
      matched = pattern.test(lines[index])
      if (!matched && process.cpuUsage(used).user > slow * 1000) return null
    }
    if (matched) found.push(index)
  }
  return found
}
const reply = question => {
  try { return answer(question) } catch { return null }
}
process.stdin.setEncoding('utf8')
process.stdin.on('data', chunk => {
  held.push(chunk)
  if (!chunk.includes('\\n')) return
  const question = JSON.parse(held.join(''))
  held = []
  process.stdout.write(JSON.stringify(reply(question)) + '\\n')
})
process.stdin.on('end', () => process.exit(0))
process.stdout.write('ready\\n')
`

export const PATTERN_TOO_SLOW = 'the regular expression takes too long to run on these files: make it simpler, with fewer repeats and none inside another'

/** What a glob of a search may hold: more would make the matching itself slow. */
export const GLOB_LIMITS = Object.freeze({ globs: 20, chars: 200, groups: 2, wildcards: 4 })

export const GLOB_REFUSED = `a glob may have ${GLOB_LIMITS.chars} characters, ${GLOB_LIMITS.groups} groups in braces and ${GLOB_LIMITS.wildcards} wildcards in one name, and no ".."; a search takes ${GLOB_LIMITS.globs} globs`

/** Where installed code can be searched after all. */
export const PACKAGE_NAMED = 'To search in an installed package, name its own folder: node_modules/<name>, or that of its scope: node_modules/@<scope>. What a test run kept is in its own folder: .viable/tests/<run>'

/** Files a search passes by because they hold credentials: environment files and the slot's own metadata. */
export const CREDENTIAL_FILE = /[\\/](?:\.env(?:\.(?!example$)[^\\/]*)?|sandbox-meta\.json)$/

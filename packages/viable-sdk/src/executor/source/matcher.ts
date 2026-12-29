import { sourceTextHelper } from '@owlmeans/viable-common'
import type { SourceQuery } from '@owlmeans/viable-common'

import { PATTERN_STRIKES, PATTERN_TIME_MS, PATTERN_TOO_SLOW, PLAIN_QUERY_CHARS } from './consts.local.js'
import { createPatternProbe } from './pattern-probe.js'
import type { LineMatcher, LineMatcherHelper, PatternProbe } from './types.local.js'

export const createLineMatcherHelper = (): LineMatcherHelper => {
  /** A pattern whose answer is `test`: how `hitsOf` is told what another process found. */
  const answeredBy = (test: (line: string) => boolean): RegExp => Object.assign(new RegExp(''), { test })

  const linesOf = (text: string): string[] => {
    const lines = new Set<string>()
    sourceTextHelper.hitsOf(text, answeredBy(line => { lines.add(line); return false }))

    return [...lines]
  }

  const plain = (pattern: RegExp): LineMatcher =>
    ({ patternFor: async () => pattern, spent: () => false, close: () => undefined })

  /** The pattern, once it is known to come back from an empty line, on which `compile` tries it in this process. */
  const vetted = async (query: SourceQuery, probe: PatternProbe, patience: () => number): Promise<RegExp | string> => {
    for (const flags of query.regex === true ? ['', 'i'] : []) {
      if (await probe.ask({ source: query.query, flags, lines: [''] }, patience()) == null) return PATTERN_TOO_SLOW
    }

    return sourceTextHelper.compile(query)
  }

  const apart = async (query: SourceQuery, until: number): Promise<LineMatcher | string> => {
    const probe = createPatternProbe()
    const patience = (): number => Math.max(1, Math.min(PATTERN_TIME_MS, until - Date.now()))
    const pattern = await vetted(query, probe, patience)
    if (typeof pattern === 'string') {
      probe.close()

      return pattern
    }
    let strikes = 0

    return {
      patternFor: async text => {
        const lines = linesOf(text)
        const matched = await probe.ask({ source: pattern.source, flags: pattern.flags, lines }, patience())
        if (matched == null) {
          strikes++

          return null
        }
        const found = new Set(matched.map(index => lines[index]))

        return answeredBy(line => found.has(line))
      },
      spent: () => strikes >= PATTERN_STRIKES,
      close: probe.close,
    }
  }

  const open: LineMatcherHelper['open'] = async (query, until) => {
    if (query.regex === true || query.query.length > PLAIN_QUERY_CHARS) return await apart(query, until)
    const pattern = sourceTextHelper.compile(query)

    return typeof pattern === 'string' ? pattern : plain(pattern)
  }

  return { open }
}

export const lineMatcherHelper = createLineMatcherHelper()

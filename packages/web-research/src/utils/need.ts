import { NEED_API_LACKING, NEED_CODE_BLOCK, NEED_CORE_TERMS, NEED_FORMS, NEED_SHORT_WORDS, NEED_STOP_WORDS, NEED_TERMS_MAX } from './need/consts.js'
import type { NeedTerm, NeedUtils } from './need/types.js'

export const createNeedUtils = (): NeedUtils => {
  /** A word in its singular form — `servers` → `server`, `libraries` → `library`. */
  const singular = (word: string): string => {
    if (word.length > 4 && word.endsWith('ies')) return `${word.slice(0, -3)}y`
    if (word.length > 3 && word.endsWith('s') && !word.endsWith('ss') && !word.endsWith('us')) return word.slice(0, -1)

    return word
  }

  const words: NeedUtils['words'] = text => text
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(word => word !== '')
    .map(singular)

  const terms: NeedUtils['terms'] = need => {
    const found: NeedTerm[] = []
    const seen = new Set<string>()
    for (const raw of need.replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase().split(/[^a-z0-9]+/)) {
      if (raw === '' || /^\d+$/.test(raw) || NEED_STOP_WORDS.has(raw)) continue
      if (raw.length < 3 && !NEED_SHORT_WORDS.has(raw)) continue
      const word = singular(raw)
      if (NEED_STOP_WORDS.has(word) || seen.has(word)) continue
      seen.add(word)
      found.push({ word, forms: [...new Set([word, ...(NEED_FORMS[word] ?? []).map(singular)])] })
      if (found.length >= NEED_TERMS_MAX) break
    }

    return found
  }

  const covers: NeedUtils['covers'] = (text, list) => {
    const core = list.slice(0, NEED_CORE_TERMS)
    if (core.length === 0) return true
    const needed = core.length <= 2 ? core.length : core.length - 1
    for (const match of text.matchAll(NEED_CODE_BLOCK)) {
      const block = new Set(words(match[2] ?? ''))
      if (core.filter(term => term.forms.some(form => block.has(form))).length >= needed) return true
    }

    return false
  }

  const lacksApi: NeedUtils['lacksApi'] = notes => NEED_API_LACKING.some(pattern => pattern.test(notes))

  return { terms, words, covers, lacksApi }
}

/** The need judgements of package research — one stateless object. */
export const needUtils = createNeedUtils()

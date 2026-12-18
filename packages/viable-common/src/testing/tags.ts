import {
  CRITERIA_REF_SEPARATOR, CRITERIA_TAG_CARD_PATTERN, CRITERIA_TAG_CLOSE, CRITERIA_TAG_CRITERION_PATTERN, CRITERIA_TAG_OPEN,
} from './consts.js'
import type { CriteriaTagHelper } from './tags/types.js'

export const createCriteriaTagHelper = (): CriteriaTagHelper => {
  const escape = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

  const card = new RegExp(`^${CRITERIA_TAG_CARD_PATTERN}$`)
  const criterion = new RegExp(`^${CRITERIA_TAG_CRITERION_PATTERN}$`)
  const refShape = new RegExp(`^(${CRITERIA_TAG_CARD_PATTERN})${escape(CRITERIA_REF_SEPARATOR)}(${CRITERIA_TAG_CRITERION_PATTERN})$`)
  const tagSource = `${escape(CRITERIA_TAG_OPEN)}(${CRITERIA_TAG_CARD_PATTERN})${escape(CRITERIA_REF_SEPARATOR)}`
    + `(${CRITERIA_TAG_CRITERION_PATTERN})${escape(CRITERIA_TAG_CLOSE)}`

  const ref: CriteriaTagHelper['ref'] = (code, id) => {
    if (!card.test(code)) throw new TypeError(`A criterion tag cannot carry the card code "${code}"`)
    if (!criterion.test(id)) throw new TypeError(`A criterion tag cannot carry the criterion id "${id}"`)

    return `${code}${CRITERIA_REF_SEPARATOR}${id}`
  }

  const tag: CriteriaTagHelper['tag'] = (code, id) => `${CRITERIA_TAG_OPEN}${ref(code, id)}${CRITERIA_TAG_CLOSE}`

  const carried = (code: string, id: string): boolean => card.test(code) && criterion.test(id)

  const tagOf: CriteriaTagHelper['tagOf'] = (code, id) => carried(code, id) ? tag(code, id) : null

  const refOf: CriteriaTagHelper['refOf'] = (code, id) => carried(code, id) ? ref(code, id) : null

  const parseRef: CriteriaTagHelper['parseRef'] = value => {
    const match = refShape.exec(value)

    return match == null ? null : { card: match[1], criterion: match[2] }
  }

  const refsOf: CriteriaTagHelper['refsOf'] = text => {
    const found = new Set<string>()
    for (const match of text.matchAll(new RegExp(tagSource, 'g'))) found.add(`${match[1]}${CRITERIA_REF_SEPARATOR}${match[2]}`)

    return [...found]
  }

  const namePattern: CriteriaTagHelper['namePattern'] = refs => {
    if (refs.length === 0) throw new TypeError('A criteria test-name pattern needs at least one ref')

    return [...new Set(refs)].map(value => {
      const parts = parseRef(value)
      if (parts == null) throw new TypeError(`"${value}" is not a <card>/<criterion> ref`)

      return escape(tag(parts.card, parts.criterion))
    }).join('|')
  }

  return { tag, ref, tagOf, refOf, parseRef, refsOf, namePattern }
}

export const criteriaTagHelper = createCriteriaTagHelper()

import { ANSWER_PREFIX } from './answer/consts.local.js'
import type { CheckJobAnswerHelper } from './answer/types.js'

export const createCheckJobAnswerHelper = (): CheckJobAnswerHelper => {
  const parse: CheckJobAnswerHelper['parse'] = error => {
    const match = ANSWER_PREFIX.exec(error)
    if (match == null) return null

    return { domain: match[1]!, code: match[2]!, reason: error.slice(match[0].length) }
  }

  const codeOf: CheckJobAnswerHelper['codeOf'] = error => error.slice(error.indexOf(':') + 1)

  return { parse, codeOf }
}

export const checkJobAnswerHelper = createCheckJobAnswerHelper()

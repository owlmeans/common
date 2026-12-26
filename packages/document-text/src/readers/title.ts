import { textUtils } from '../utils/text.js'
import { xmlUtils } from '../utils/xml.js'
import { JUNK_TITLE, TITLE_ELEMENT, TITLE_MAX_CHARS, TITLE_MIN_LETTERS } from './title/consts.local.js'
import type { TitleHelper } from './title/types.js'

export const createTitleHelper = (): TitleHelper => {
  const property: TitleHelper['property'] = xml => {
    let inside = false
    let title = ''
    xmlUtils.walk(xml, token => {
      if (token.name === TITLE_ELEMENT) inside = token.kind === 'open'
      else if (inside && token.kind === 'text') title += token.text
    })

    return title === '' ? undefined : title
  }

  const of: TitleHelper['of'] = (own, markdown) => {
    const named = own != null ? textUtils.line(own, TITLE_MAX_CHARS) : ''
    if (textUtils.letters(named) >= TITLE_MIN_LETTERS && !JUNK_TITLE.test(named)) return named
    const heading = textUtils.heading(markdown)

    return heading != null && textUtils.letters(heading) > 0 ? textUtils.line(heading, TITLE_MAX_CHARS) : undefined
  }

  return { property, of }
}

export const titleHelper = createTitleHelper()

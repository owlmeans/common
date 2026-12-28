import { DocumentWarningKind } from '../consts.js'
import { textUtils } from '../utils/text.js'
import { titleHelper } from './title.js'
import type { DocumentReader } from './types.js'

/** A text file as it is; `headed` reads its title from the first Markdown heading. */
export const createPlainReader = ({ headed }: { headed: boolean }): DocumentReader => {
  const read: DocumentReader['read'] = async (bytes, { charset }) => {
    const { text, guessed } = textUtils.decode(bytes, charset)
    const title = headed ? titleHelper.of(undefined, text) : undefined

    return {
      text: text.trim(),
      ...(title != null ? { title } : {}),
      warnings: guessed != null ? [{ kind: DocumentWarningKind.EncodingGuessed, encoding: guessed }] : [],
    }
  }

  return { read }
}

export const markdownReader = createPlainReader({ headed: true })
export const textReader = createPlainReader({ headed: false })

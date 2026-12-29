import { CHECK_JOB_DIR } from '../testing/consts.js'
import { PACKAGE_SEARCH_SKIPPED, SOURCE_SEARCH_SKIPPED } from './consts.js'
import type { SearchScopeHelper } from './search-scope/types.js'

/** The folder of the innermost installed package a path is in, or of a scope of them, and the path within it. */
const PACKAGE_FOLDER = /^(?:.*\/)?node_modules\/(?:@[^/]+|(?:@[^/]+\/)?[^@./][^/]*(\/.*)?)$/

export const createSearchScopeHelper = (): SearchScopeHelper => {
  const holds = (path: string, names: readonly string[]): boolean => path.split('/').some(name => names.includes(name))

  const namedOf: SearchScopeHelper['namedOf'] = folders => folders.filter(folder => {
    if (folder === CHECK_JOB_DIR || folder.startsWith(`${CHECK_JOB_DIR}/`)) return !holds(folder, PACKAGE_SEARCH_SKIPPED)
    const found = PACKAGE_FOLDER.exec(folder)

    return found != null && !holds(found[1] ?? '', PACKAGE_SEARCH_SKIPPED)
  })

  const closed: SearchScopeHelper['closed'] = (folder, named = []) => {
    const own = named.find(one => folder === one || folder.startsWith(`${one}/`))

    return own != null ? holds(folder.slice(own.length), PACKAGE_SEARCH_SKIPPED) : holds(folder, SOURCE_SEARCH_SKIPPED)
  }

  return { namedOf, closed }
}

export const searchScopeHelper = createSearchScopeHelper()

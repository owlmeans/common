import nodeFs from 'node:fs'
import fsp from 'node:fs/promises'
import p from 'node:path'

import { BINARY_PROBE_BYTES, SOURCE_SEARCH_SKIPPED, SOURCE_TOOL_LIMITS, censusHelper, searchScopeHelper, sourceTextHelper } from '@owlmeans/viable-common'
import type { SearchSourcesResult } from '@owlmeans/viable-common'

import { CREDENTIAL_FILE, GLOB_LIMITS, GLOB_REFUSED, PACKAGE_NAMED, PATTERN_TOO_SLOW, SEARCH_TIME_MS, SOURCE_READ_AHEAD } from './consts.local.js'
import { sourceGlobHelper } from './globs.js'
import { lineMatcherHelper } from './matcher.js'
import type { SourceToolsHost } from './types.js'
import type { SearchedFile, SourceListing, SourceSearch } from './types.local.js'

export const makeSourceSearch = ({ root, files, list, searchMs = SEARCH_TIME_MS }: SourceToolsHost): SourceSearch => {
  const { maxFiles, maxFileBytes, maxHits } = SOURCE_TOOL_LIMITS

  const isIn = (path: string, folder: string): boolean => path === folder || path.startsWith(`${folder}/`)

  /** Lists the tree folder by folder, entering only what a search may: whatever a glob says, no other folder is read. */
  const listed = async (folders: string[], include: string[], exclude: string[], until: number): Promise<SourceListing> => {
    const cwd = await files.within('')
    const named = searchScopeHelper.namedOf(folders)
    let complete = true

    const enters = async (folder: string): Promise<boolean> => {
      if (folders.length > 0 && folder !== '' && !folders.some(own => isIn(own, folder) || isIn(folder, own))) return false

      // The way to a folder that was named, though nothing else on it is read.
      if (named.some(own => isIn(own, folder))) return true

      return await files.within(folder).then(path => !searchScopeHelper.closed(p.relative(cwd, path), named), () => false)
    }

    const readdir = (folder: string, options: { withFileTypes: true }, done: (error: NodeJS.ErrnoException | null, entries: nodeFs.Dirent[]) => void): void => {
      if (Date.now() > until) {
        complete = false
        done(null, [])

        return
      }
      void enters(p.relative(cwd, folder)).then(open => {
        if (!open) {
          done(null, [])

          return
        }
        nodeFs.readdir(folder, options, (error, entries) => {
          if (error != null && error.code !== 'ENOENT') complete = false
          done(null, error == null ? entries : [])
        })
      })
    }

    const found = await list(include, {
      cwd, ignore: exclude, dot: true, onlyFiles: true, followSymbolicLinks: false, extglob: false,
      fs: { ...nodeFs, readdir: readdir as typeof nodeFs.readdir },
    })
    // A glob that is a plain path is answered without listing its folder.
    const paths = found.filter(path => !path.startsWith('../') && !searchScopeHelper.closed(p.dirname(path), named)
      && (folders.length === 0 || folders.some(folder => isIn(path, folder))))

    return { paths: paths.sort(), complete }
  }

  const isText = (bytes: Buffer): boolean => sourceTextHelper.isText(bytes.toString('latin1', 0, BINARY_PROBE_BYTES))

  const headOf = async (path: string): Promise<Buffer> => {
    const handle = await fsp.open(path)
    try {
      const { buffer, bytesRead } = await handle.read(Buffer.alloc(BINARY_PROBE_BYTES), 0, BINARY_PROBE_BYTES, 0)

      return buffer.subarray(0, bytesRead)
    } finally {
      await handle.close()
    }
  }

  const read = async (file: string): Promise<SearchedFile> => {
    try {
      const path = await files.within(file)
      if (CREDENTIAL_FILE.test(path)) return {}
      const { size } = await fsp.stat(path)
      if (size > maxFileBytes) return { missed: !(censusHelper.binaryByExtension(file) ?? !isText(await headOf(path))) }
      const bytes = await fsp.readFile(path)
      if (!isText(bytes)) return {}

      return { text: bytes.toString('utf-8').replace(/^\uFEFF/, '') }
    } catch (error) {
      return (error as NodeJS.ErrnoException).code === 'ENOENT' ? { gone: true } : { missed: true }
    }
  }

  const search: SourceSearch['search'] = async ({ dirs = [], include = [], exclude = [], context, maxHits: wanted, ...query }) => {
    const until = Date.now() + searchMs
    const most = Math.min(maxHits, Math.max(1, Math.trunc(wanted ?? maxHits) || maxHits))
    const answer: SearchSourcesResult = { hits: [], files: 0, skipped: 0, truncated: false }

    const globsOf = (globs: string[]): string[] =>
      globs.map(glob => sourceGlobHelper.read(glob, root)).filter(glob => glob != null)
    const [included, excluded] = [globsOf(include), globsOf(exclude)]
    if (include.length + exclude.length > GLOB_LIMITS.globs || included.length + excluded.length < include.length + exclude.length) {
      return { ...answer, error: GLOB_REFUSED }
    }
    const tree = await files.within('')
    const folders = await Promise.all(dirs.map(async dir => p.relative(tree, await files.within(dir))))
    const named = searchScopeHelper.namedOf(folders)
    const closed = folders.find(folder => searchScopeHelper.closed(folder, named))
      ?? included.find(glob => !glob.startsWith('!') && searchScopeHelper.closed(p.dirname(glob), named))
    if (closed != null) return { ...answer, error: `${closed} is not searched: it is, or is inside, one of ${SOURCE_SEARCH_SKIPPED.join(', ')}. ${PACKAGE_NAMED}` }

    const matcher = await lineMatcherHelper.open(query, until)
    if (typeof matcher === 'string') return { ...answer, error: matcher }
    try {
      const { paths, complete } = await listed(
        folders.includes('') ? [] : folders, included.some(glob => !glob.startsWith('!')) ? included : ['**/*', ...included], excluded, until
      )
      answer.truncated = !complete
      for (let at = 0; at < paths.length; at += SOURCE_READ_AHEAD) {
        const batch = paths.slice(at, at + SOURCE_READ_AHEAD)
        for (const [index, file] of (await Promise.all(batch.map(read))).entries()) {
          if (answer.files >= maxFiles || Date.now() > until || matcher.spent()) {
            answer.skipped += paths.length - at - index
            answer.truncated = true

            return matcher.spent() ? { ...answer, error: PATTERN_TOO_SLOW } : answer
          }
          if (file.gone === true) continue
          const pattern = file.text == null ? null : await matcher.patternFor(file.text)
          if (file.text == null || pattern == null) {
            answer.skipped++
            answer.truncated ||= file.missed === true || file.text != null
            continue
          }
          answer.files++
          // One more than asked for: only a match that is left out makes the answer a cut one.
          for (const hit of sourceTextHelper.hitsOf(file.text, pattern, context, most - answer.hits.length + 1)) {
            answer.hits.push({ path: batch[index], ...hit })
          }
          if (answer.hits.length > most) {
            return { ...answer, hits: answer.hits.slice(0, most), truncated: true }
          }
        }
      }

      return matcher.spent() ? { ...answer, error: PATTERN_TOO_SLOW } : answer
    } finally {
      matcher.close()
    }
  }

  return { search }
}

import { createHash } from 'node:crypto'
import { createReadStream } from 'node:fs'
import fsp from 'node:fs/promises'

import { BINARY_PROBE_BYTES, SLOT_BINARY_MAX_BYTES, SOURCE_TOOL_LIMITS, sourceTextHelper } from '@owlmeans/viable-common'

import { SOURCE_READ_AHEAD } from './source/consts.local.js'
import { makeSourceSearch } from './source/search.js'
import type { SourceToolsHelper, SourceToolsHost } from './source/types.js'
import type { TextFile } from './source/types.local.js'

export const makeSourceToolsHelper = (host: SourceToolsHost): SourceToolsHelper => {
  const { files, refused } = host
  const { maxEdits, maxHashes } = SOURCE_TOOL_LIMITS

  const hashOf = (content: string | Uint8Array): string => createHash('sha256').update(content).digest('hex')

  const isAbsent = (error: unknown): boolean =>
    ['ENOENT', 'ENOTDIR'].includes((error as NodeJS.ErrnoException).code ?? '')

  /** The hash of the file at a path, never holding the file; `null` where there is none. */
  const hashAt = async (path: string): Promise<string | null> => {
    const hash = createHash('sha256')
    try {
      if (!(await fsp.stat(path)).isFile()) return null
      for await (const chunk of createReadStream(path)) hash.update(chunk as Buffer)

      return hash.digest('hex')
    } catch (error) {
      if (isAbsent(error)) return null
      throw error
    }
  }

  /** A text file whole, `null` where there is none; refuses what is not text. */
  const textAt = async (path: string, name: string): Promise<TextFile | null> => {
    try {
      const stat = await fsp.stat(path)
      if (!stat.isFile()) throw refused(`${name} is not a file`)
      if (stat.size > SLOT_BINARY_MAX_BYTES) throw refused(`${name} is too large to read as text: ${stat.size} bytes, at most ${SLOT_BINARY_MAX_BYTES}`)
      const bytes = await fsp.readFile(path)
      if (!sourceTextHelper.isText(bytes.toString('latin1', 0, BINARY_PROBE_BYTES))) throw refused(`${name} is a binary file, not text`)

      return { text: bytes.toString('utf-8'), bytes }
    } catch (error) {
      if (isAbsent(error)) return null
      throw error
    }
  }

  const readRange: SourceToolsHelper['readRange'] = async ({ filePath, from, lines }) => {
    const file = await textAt(await files.within(filePath), filePath)

    return file == null ? {} : { ...sourceTextHelper.slice(file.text, from, lines), hash: hashOf(file.bytes) }
  }

  const hashFiles: SourceToolsHelper['hashFiles'] = async ({ paths }) => {
    if (paths.length > maxHashes) throw refused(`hashFiles takes at most ${maxHashes} paths, not ${paths.length}`)
    const hashes: [string, string | null][] = []
    for (let at = 0; at < paths.length; at += SOURCE_READ_AHEAD) {
      hashes.push(...await Promise.all(paths.slice(at, at + SOURCE_READ_AHEAD)
        .map(async (path): Promise<[string, string | null]> => [path, await hashAt(await files.within(path))])))
    }

    return { hashes: Object.fromEntries(hashes) }
  }

  const writeFileIf: SourceToolsHelper['writeFileIf'] = async ({ filePath, content, expect }) => {
    if (typeof content !== 'string') throw refused(`no content was given for ${filePath}`)

    return await files.exclusive(filePath, async () => {
      const path = await files.within(filePath)
      const held = await hashAt(path)
      if ((held ?? 'absent') !== expect) return { written: false, hash: held }
      await files.replace(path, content)

      return { written: true, hash: hashOf(content) }
    })
  }

  const applyEdits: SourceToolsHelper['applyEdits'] = async ({ filePath, expect, edits }) => {
    if (edits.length > maxEdits) throw refused(`applyEdits takes at most ${maxEdits} edits, not ${edits.length}`)

    return await files.exclusive(filePath, async () => {
      const path = await files.within(filePath)
      const file = await textAt(path, filePath)
      if (file == null) return { applied: false, hash: null, changed: true }
      const hash = hashOf(file.bytes)
      if (hash !== expect) return { applied: false, hash, changed: true }
      if (!Buffer.from(file.text).equals(file.bytes)) throw refused(`${filePath} is not UTF-8 text: an edit would damage it`)
      const { text, failed } = sourceTextHelper.edit(file.text, edits)
      if (text == null) return { applied: false, hash, ...(failed != null ? { failed } : {}) }
      await files.replace(path, text)

      return { applied: true, hash: hashOf(text) }
    })
  }

  return { searchSources: makeSourceSearch(host).search, readRange, hashFiles, writeFileIf, applyEdits }
}

import { realpath, stat } from 'node:fs/promises'
import { isAbsolute, join, sep } from 'node:path'
import { UPLOAD_MAX_FILES } from './consts.local.js'
import { BrowserSessionError } from './errors.js'
import type { UploadFiles } from './types.local.js'

/**
 * The files a session's `upload` may choose — inside `root` (a relative path resolves there; an
 * absolute one must lie in it after every link is followed), regular files only. Without a root
 * nothing is chosen. Messages name the file as given, never the folder's place on the machine.
 */
export const makeUploadFiles = (root: string | undefined): UploadFiles => {
  const resolve: UploadFiles['resolve'] = async files => {
    if (root == null) {
      throw new BrowserSessionError('upload: this session has no folder to choose files from (it was opened without an uploadRoot)')
    }
    if (!Array.isArray(files) || files.length === 0 || !files.every(file => typeof file === 'string' && file.trim() !== '')) {
      throw new BrowserSessionError('upload needs at least one file (a path inside the upload folder)')
    }
    if (files.length > UPLOAD_MAX_FILES) {
      throw new BrowserSessionError(`upload chooses at most ${UPLOAD_MAX_FILES} files at once, not ${files.length}`)
    }
    let base: string
    try {
      base = await realpath(root)
    } catch {
      throw new BrowserSessionError('upload: the upload folder does not exist')
    }

    const paths: string[] = []
    for (const file of files) {
      let real: string
      try {
        real = await realpath(isAbsolute(file) ? file : join(base, file))
      } catch {
        throw new BrowserSessionError(`upload: no file "${file}" in the upload folder`)
      }
      if (!real.startsWith(`${base}${sep}`)) {
        throw new BrowserSessionError(`upload: "${file}" is outside the upload folder — name a file inside it`)
      }
      if (!(await stat(real)).isFile()) throw new BrowserSessionError(`upload: "${file}" is not a file`)
      paths.push(real)
    }

    return paths
  }

  return { resolve }
}

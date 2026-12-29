import { randomUUID } from 'node:crypto'
import fsp from 'node:fs/promises'
import p from 'node:path'

import { fileTurns } from './tree-file/turns.js'
import type { TreeFileHelper, TreeFileHost } from './tree-file/types.js'

export const makeTreeFileHelper = (host: TreeFileHost): TreeFileHelper => {
  const real = async (path: string): Promise<string> => {
    try {
      return await fsp.realpath(path)
    } catch (error) {
      const { code } = error as NodeJS.ErrnoException
      if (code !== 'ENOENT' && code !== 'ENOTDIR') throw error
      const folder = p.dirname(path)

      return folder === path ? path : p.join(await real(folder), p.basename(path))
    }
  }

  const within: TreeFileHelper['within'] = async file => {
    const path = await real(host.resolve(file))
    const root = await real(host.resolve(''))
    if (path !== root && !path.startsWith(`${root}${p.sep}`)) throw host.escaped(file)

    return path
  }

  const exclusive: TreeFileHelper['exclusive'] = async (file, change) =>
    await fileTurns.take(await real(host.resolve(file)), change)

  const replace: TreeFileHelper['replace'] = async (path, content) => {
    await fsp.mkdir(p.dirname(path), { recursive: true })
    const mode = await fsp.stat(path).then(stat => stat.mode, () => null)
    const temporary = `${path}.${randomUUID()}.tmp`
    try {
      await fsp.writeFile(temporary, content, { flag: 'wx' })
      // Set apart from the write: the process's umask would take bits off a mode given to it.
      if (mode != null) await fsp.chmod(temporary, mode & 0o7777)
      await fsp.rename(temporary, path)
    } finally {
      await fsp.rm(temporary, { force: true })
    }
  }

  return { within, exclusive, replace }
}

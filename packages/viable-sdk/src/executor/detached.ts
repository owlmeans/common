import fsp from 'node:fs/promises'
import p from 'node:path'

import { spawnHelper } from './spawn.js'
import type { DetachedRecordUtils } from './detached/types.js'

/** Bound to the hosting executor's log: a state file that cannot be written is said there, never thrown. */
export const makeDetachedRecordUtils = (log: (line: string) => void): DetachedRecordUtils => {
  const write: DetachedRecordUtils['write'] = async (file, state) => {
    await fsp.mkdir(p.dirname(file), { recursive: true })
      .then(async () => await fsp.writeFile(file, JSON.stringify(state, null, 2)))
      .catch(error => log(`${file}: state not written: ${String(error)}`))
  }

  const persist: DetachedRecordUtils['persist'] = async (holder, file, state) => {
    holder.persisting = holder.persisting.then(async () => await write(file, state))
    await holder.persisting
  }

  const read: DetachedRecordUtils['read'] = async <T>(file: string): Promise<T | null> =>
    await fsp.readFile(file, 'utf8').then(text => JSON.parse(text) as T).catch(() => null)

  const sweep: DetachedRecordUtils['sweep'] = async needles => {
    const pids = await spawnHelper.findProcesses(needles)
    await Promise.all(pids.map(async pid => await spawnHelper.killPidGroupAndWait(pid)))

    return pids.length
  }

  const idOf: DetachedRecordUtils['idOf'] = (value, pattern) => typeof value === 'string' && pattern.test(value) ? value : null

  return { persist, write, read, sweep, idOf }
}

import { spawn } from 'node:child_process'
import fs from 'node:fs'
import fsp from 'node:fs/promises'
import p from 'node:path'

import { spawnHelper } from './spawn.js'
import { checkReportHelper } from './tests/report.js'
import type { DetachedRecordUtils } from './detached/types.js'
import type { TestRunLog } from './types.js'

/** Bound to the hosting process's log: a state file that cannot be written is said there, never thrown. */
export const makeDetachedRecordUtils = (log: TestRunLog): DetachedRecordUtils => {
  const write: DetachedRecordUtils['write'] = async (file, state) => {
    await fsp.mkdir(p.dirname(file), { recursive: true })
      .then(async () => await fsp.writeFile(file, JSON.stringify(state, null, 2)))
      .catch(error => { log.warn('A detached state file was not written', { file, error }) })
  }

  const persist: DetachedRecordUtils['persist'] = async (holder, file, state) => {
    holder.persisting = holder.persisting.then(async () => await write(file, state))
    await holder.persisting
  }

  const read: DetachedRecordUtils['read'] = async <T>(file: string): Promise<T | null> =>
    await fsp.readFile(file, 'utf8').then(text => JSON.parse(text) as T).catch(() => null)

  const killGroup: DetachedRecordUtils['killGroup'] = async (pid, options) => {
    if (pid == null) return
    await spawnHelper.killPidGroupAndWait(pid, options)
  }

  const reapGroup: DetachedRecordUtils['reapGroup'] = pid => {
    if (pid == null) return
    try {
      // The group only, never the bare pid: the leader has exited and its pid may already be another's.
      process.kill(-pid, 'SIGKILL')
    } catch {
      // Nothing left in the group.
    }
  }

  const sweep: DetachedRecordUtils['sweep'] = async needles => {
    const pids = await spawnHelper.findProcesses(needles)
    await Promise.all(pids.map(async pid => await killGroup(pid)))

    return pids.length
  }

  const spawnLogged: DetachedRecordUtils['spawnLogged'] = (argv, options) => {
    const fd = fs.openSync(options.log, 'a')
    try {
      // No shell: the arguments reach bun verbatim. Its own group, so a kill takes everything it started.
      return spawn('bun', argv, { cwd: options.cwd, detached: true, stdio: ['ignore', fd, fd], env: options.env })
    } finally {
      fs.closeSync(fd)
    }
  }

  const prune: DetachedRecordUtils['prune'] = async (dir, keep, options = {}) => {
    const entries = await fsp.readdir(dir).catch(() => [] as string[])
    const groups = new Map<string, { names: string[], at: number }>()
    for (const name of entries) {
      const id = options.idOf != null ? options.idOf(name) : name
      if (id == null || options.exclude?.has(id) === true) continue
      const stat = await fsp.stat(p.join(dir, name)).catch(() => null)
      if (stat == null) continue
      const group = groups.get(id) ?? { names: [], at: 0 }
      group.names.push(name)
      group.at = Math.max(group.at, stat.mtimeMs)
      groups.set(id, group)
    }
    const stale = [...groups.values()].sort((a, b) => b.at - a.at).slice(Math.max(0, keep))
    await Promise.all(stale.flatMap(group => group.names.map(async name =>
      await fsp.rm(p.join(dir, name), { recursive: true, force: true }).catch(error => {
        log.warn('A run folder was not pruned', { dir, name, error })
      }))))

    return stale.length
  }

  const readTail: DetachedRecordUtils['readTail'] = async (file, bytes) => {
    const handle = await fsp.open(file, 'r').catch(() => null)
    if (handle == null) return ''
    try {
      const { size } = await handle.stat()
      const length = Math.min(size, bytes)
      const buffer = Buffer.alloc(length)
      await handle.read(buffer, 0, length, size - length)

      return checkReportHelper.tail(buffer.toString('utf8'), bytes)
    } catch {
      return ''
    } finally {
      await handle.close().catch(() => undefined)
    }
  }

  const idOf: DetachedRecordUtils['idOf'] = (value, pattern) => typeof value === 'string' && pattern.test(value) ? value : null

  return { persist, write, read, sweep, spawnLogged, killGroup, reapGroup, prune, readTail, idOf }
}

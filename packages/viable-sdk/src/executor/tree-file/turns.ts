import type { TurnsHelper } from './types.local.js'

export const createTurnsHelper = (): TurnsHelper => {
  const last = new Map<string, Promise<void>>()

  const take: TurnsHelper['take'] = async (key, run) => {
    const turn = (last.get(key) ?? Promise.resolve()).then(run)
    const ended = turn.then(() => undefined, () => undefined)
    last.set(key, ended)
    try {
      return await turn
    } finally {
      if (last.get(key) === ended) last.delete(key)
    }
  }

  return { take }
}

/** The turns at the files of this process: a file helper is built per command, the writers it must order are not. */
export const fileTurns = createTurnsHelper()

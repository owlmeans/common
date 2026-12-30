import { ATTENTION_QUIET_MS } from './consts.js'
import type { AttentionMemory } from './types.js'

/** The conversations of a host that lives between calls. `now` is the clock. */
export const createAttentionMemory = (now: () => number = Date.now): AttentionMemory => {
  const heard = new Map<string, number>()

  const goesOn = (projectId: string): boolean => {
    const last = heard.get(projectId)

    return last != null && now() - last < ATTENTION_QUIET_MS
  }

  const told: AttentionMemory['told'] = async projectId => {
    const going = goesOn(projectId)
    if (going) heard.set(projectId, now())

    return going
  }

  // Read and written in one turn: of two answers given at once only one tells.
  const claim: AttentionMemory['claim'] = async projectId => {
    const going = goesOn(projectId)
    heard.set(projectId, now())

    return !going
  }

  return { told, claim }
}

import { textUtils } from '../utils/text.js'
import {
  ATTEMPT_BUILD_TARGET, ATTEMPT_CIRCLES_MAX, ATTEMPT_ID_PATTERN, ATTEMPT_ID_PREFIX, ATTEMPT_TEXT_CHARS, ATTEMPT_TRIES_MAX,
  ATTEMPT_WRITES_MAX, ATTEMPTS_PER_TARGET, CARD_ATTEMPTS_VERSION,
} from './consts.js'
import type { AttemptsHelper, AttemptTargets } from './log/types.js'
import type { AttemptDraft, AttemptEntry, AttemptWrite } from './types.js'

export const createAttemptsHelper = (): AttemptsHelper => {
  const pattern = new RegExp(ATTEMPT_ID_PATTERN)

  const targetOf: AttemptTargets = Object.freeze({
    criterion: (id: string) => `criterion:${id}`,
    gap: (id: string) => `gap:${id}`,
    finding: (key: string) => `finding:${key}`,
    test: (file: string, name: string) => `test:${file}#${name}`,
    build: () => ATTEMPT_BUILD_TARGET,
  })

  const clip = (text: string): string => textUtils.clip(text, ATTEMPT_TEXT_CHARS)

  const empty: AttemptsHelper['empty'] = () => ({ version: CARD_ATTEMPTS_VERSION, entries: [] })

  const of: AttemptsHelper['of'] = (document, target) => (document?.entries ?? []).filter(entry => entry.target === target)

  const countOf: AttemptsHelper['countOf'] = (document, target) => {
    const counts = document?.counts
    if (counts != null && Object.hasOwn(counts, target)) return { ...counts[target]! }
    // A log without counters: what its entries say.
    const since = document?.resets != null && Object.hasOwn(document.resets, target) ? document.resets[target]! : ''
    const entries = of(document, target).filter(entry => entry.at > since)

    return { tries: entries.length, circles: entries.filter(entry => entry.circle != null).length }
  }

  /** The newest entry is never trimmed, so the ids held always name the highest one given. */
  const nextId = (entries: readonly AttemptEntry[]): string => {
    const highest = entries.reduce((most, entry) =>
      pattern.test(entry.id) ? Math.max(most, Number(entry.id.slice(ATTEMPT_ID_PREFIX.length))) : most, 0)

    return `${ATTEMPT_ID_PREFIX}${highest + 1}`
  }

  const bounded = (draft: AttemptDraft): AttemptDraft => ({
    ...draft,
    failed: { ...draft.failed, summary: clip(draft.failed.summary) },
    proposed: clip(draft.proposed),
    wrote: draft.wrote.slice(0, ATTEMPT_WRITES_MAX),
    ...(draft.observed != null ? { observed: clip(draft.observed) } : {}),
    ...(draft.circle != null ? { circle: { ...draft.circle, why: clip(draft.circle.why) } } : {}),
  })

  const append: AttemptsHelper['append'] = (document, draft) => {
    const current = document ?? empty()
    const count = countOf(current, draft.target)
    const entries = [...current.entries, { ...bounded(draft), id: nextId(current.entries) }]
    const own = entries.filter(entry => entry.target === draft.target)
    const dropped = new Set(own.slice(0, Math.max(0, own.length - ATTEMPTS_PER_TARGET)))

    return {
      ...current,
      version: CARD_ATTEMPTS_VERSION,
      entries: entries.filter(entry => !dropped.has(entry)),
      counts: {
        ...current.counts,
        [draft.target]: { tries: count.tries + 1, circles: count.circles + (draft.circle != null ? 1 : 0) },
      },
    }
  }

  /**
   * The content `path` had right before (`side: before`) or right after the try at `at`: its own write says it, else what
   * the last earlier try left, else what the first later one found. `undefined` — no try of the target wrote the file.
   */
  const contentAt = (entries: readonly AttemptEntry[], at: number, side: 'before' | 'after', path: string): string | null | undefined => {
    const writes = entries.map(entry => entry.wrote.find(write => write.path === path))
    const own = writes[at]
    if (own != null) return own[side]
    const earlier = writes.slice(0, at).findLast(write => write != null)

    return earlier != null ? earlier.after : writes.slice(at).find(write => write != null)?.before
  }

  const stateCircleOf: AttemptsHelper['stateCircleOf'] = (document, target, wrote) => {
    const entries = of(document, target)
    const changed = wrote.filter(write => write.before !== write.after)
    if (changed.length === 0) return entries.at(-1) ?? null
    const stood = (at: number, side: 'before' | 'after'): boolean =>
      changed.every((write: AttemptWrite) => contentAt(entries, at, side, write.path) === write.after)

    return entries.findLast((_, at) => stood(at, 'after') || stood(at, 'before')) ?? null
  }

  const closed: AttemptsHelper['closed'] = (document, target) => {
    const { tries, circles } = countOf(document, target)

    return circles > ATTEMPT_CIRCLES_MAX || tries >= ATTEMPT_TRIES_MAX
  }

  const reset: AttemptsHelper['reset'] = (document, target, at) => {
    const current = document ?? empty()

    return {
      ...current,
      counts: { ...current.counts, [target]: { tries: 0, circles: 0 } },
      resets: { ...current.resets, [target]: at },
    }
  }

  return { empty, append, of, countOf, stateCircleOf, closed, reset, targetOf }
}

export const attemptsHelper = createAttemptsHelper()

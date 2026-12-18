import type { DeadlineHelper } from './deadline/types.js'

export const createDeadlineHelper = (): DeadlineHelper => {
  const of: DeadlineHelper['of'] = source => {
    const remaining = source.remainingMs()

    return remaining != null ? Date.now() + remaining : undefined
  }

  const earliest: DeadlineHelper['earliest'] = (...deadlines) => {
    const given = deadlines.filter((deadline): deadline is number => deadline != null)

    return given.length > 0 ? Math.min(...given) : undefined
  }

  const remaining: DeadlineHelper['remaining'] = deadlineAt =>
    deadlineAt != null ? Math.max(0, deadlineAt - Date.now()) : undefined

  const passed: DeadlineHelper['passed'] = deadlineAt => deadlineAt != null && Date.now() >= deadlineAt

  return { of, earliest, remaining, passed }
}

export const deadlineHelper = createDeadlineHelper()

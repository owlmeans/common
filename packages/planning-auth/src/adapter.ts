import { makePlanningAuthPlugin } from './plugin.js'
import { AssigneeKind, FieldsInvalid, mentionHelper, TYPE_MAX, WorkcardConflict } from '@owlmeans/planning'
import type { Assignee, PlanningScope } from '@owlmeans/planning'
import { OWLMEANS_PLANNING_AUTH_PROVIDER, PLANNING_AUTH_HUMAN_TYPE, PLANNING_AUTH_NON_HUMAN_TYPE } from './consts.js'
import { PLANNING_AUTH_SUBJECT_NICKNAME_PREFIX, PLANNING_AUTH_SUBJECT_SUFFIX_MAX } from './consts.local.js'
import type { PlanningAuth, PlanningAuthIdentity, PlanningAuthOptions } from './types.js'

/** Authentication integration is an optional planning adapter; planning itself knows no user system. */
export const makePlanningAuth = (opts: PlanningAuthOptions): PlanningAuth => {
  const provider = opts.provider ?? OWLMEANS_PLANNING_AUTH_PROVIDER
  const humanType = opts.humanType ?? PLANNING_AUTH_HUMAN_TYPE
  const nonHumanType = opts.nonHumanType ?? PLANNING_AUTH_NON_HUMAN_TYPE
  const width = (text: string): number => [...text].length
  /**
   * A name cut, by whole characters, until both it and its key fit the assignee schema (`TYPE_MAX`): the key's
   * normalization and lower-casing may lengthen it (`ﷺ`, `İ`), so the key is measured too. `undefined` when nothing
   * usable remains.
   */
  const fit = (text: string, max: number = TYPE_MAX): string | undefined => {
    const chars = [...text.trim()].slice(0, max)
    let name = chars.join('').trim()
    while (chars.length > 0 && width(mentionHelper.nicknameKey(name)) > max) {
      chars.pop()
      name = chars.join('').trim()
    }

    return mentionHelper.nicknameKey(name) === '' ? undefined : name
  }
  /** A name another person carries, kept apart by the end of the subject; the name is cut so the whole fits. */
  const apart = (nickname: string, externalId: string): string => {
    const suffix = `-${[...encodeURIComponent(externalId)].slice(-PLANNING_AUTH_SUBJECT_SUFFIX_MAX).join('')}`

    return `${fit(nickname, TYPE_MAX - suffix.length) ?? ''}${suffix}`
  }
  /** The subject's own nickname: what every unusable or refused name falls back to. */
  const subjectNickname = (externalId: string): string =>
    fit(`${PLANNING_AUTH_SUBJECT_NICKNAME_PREFIX}${externalId}`) ?? PLANNING_AUTH_SUBJECT_NICKNAME_PREFIX
  /** The host's name for a person about to be created (`nicknameOf`); a failure or an unusable answer is none. */
  const preferredNickname = async (scope: PlanningScope): Promise<string | undefined> => {
    if (opts.nicknameOf == null) return undefined
    try {
      const answer = await opts.nicknameOf(scope)
      return typeof answer === 'string' ? fit(answer) : undefined
    } catch {
      return undefined
    }
  }
  // `preferred` is asked only once no assignee holds the identity: resolving a known person costs nothing more.
  const resolve = async (identity: PlanningAuthIdentity, preferred?: () => Promise<string | undefined>): Promise<Assignee> => {
    if (identity.externalId.trim() === '') throw new FieldsInvalid('auth:external-id-required')
    const authentication = { provider, externalId: identity.externalId }
    const planning = opts.planning()
    const existing = async () => (await planning.assignees.list({ authentication, size: 1 })).items[0]
    const found = await existing()
    if (found != null) return found
    const kind = identity.kind ?? AssigneeKind.Human
    if (mentionHelper.nicknameKey(identity.nickname) === '') throw new FieldsInvalid('auth:nickname-required')
    const type = identity.type ?? (kind === AssigneeKind.Human ? humanType : nonHumanType)
    const create = async (name: string): Promise<Assignee> => {
      const save = async (nickname: string): Promise<Assignee> =>
        await planning.assignees.create({ nickname, kind, type, fields: identity.fields ?? {}, authentication })
      // A nickname collision must never link an existing person to a different authentication subject.
      const taken = (await planning.assignees.list({ nickname: name, size: 1 })).total > 0
      try {
        return await save(taken ? apart(name, identity.externalId) : name)
      } catch (error) {
        if (!(error instanceof WorkcardConflict)) throw error
        const raced = await existing()
        if (raced != null) return raced
        // The name is somebody's this scope does not see (`PlanningScope.participants`), or was taken a moment ago.
        if (taken) throw error
        return await save(apart(name, identity.externalId))
      }
    }
    const nickname = (await preferred?.()) ?? fit(identity.nickname) ?? subjectNickname(identity.externalId)
    try {
      return await create(nickname)
    } catch (error) {
      // A name the store refuses (its own rules beyond the schema's length) never stops a person resolving:
      // they are created under their subject instead. Any other refusal, or the subject's own, stands.
      const fallback = subjectNickname(identity.externalId)
      if (!(error instanceof FieldsInvalid) || nickname === fallback) throw error
      return await create(fallback)
    }
  }
  const adapter: PlanningAuth = {
    assigneeFor: async identity => await resolve(identity),
    teamFor: async group => {
      const planning = opts.planning()
      const externalId = `${provider}:${group.externalId}`
      const found = (await planning.teams.list({ externalId, size: 1 })).items[0]
      if (found != null) return found
      try { return await planning.teams.create({ name: group.name, externalId }) } catch (error) {
        if (!(error instanceof WorkcardConflict)) throw error
        const raced = (await planning.teams.list({ externalId, size: 1 })).items[0]
        if (raced == null) throw error
        return raced
      }
    },
    scopeFor: async scope => {
      const externalId = scope.profileId ?? scope.userId ?? scope.actor?.profileId ?? scope.actor?.userId
      const reporter = externalId == null ? undefined
        : await resolve({ externalId, nickname: `user-${externalId}`, kind: AssigneeKind.Human }, async () => await preferredNickname(scope))
      const assignee = opts.defaultAssignee == null ? undefined : await resolve({ ...opts.defaultAssignee, kind: opts.defaultAssignee.kind ?? AssigneeKind.NonHuman })
      return { ...scope, ...(reporter?.id != null ? { assigneeId: reporter.id } : {}), ...(assignee?.id != null ? { defaultAssigneeId: assignee.id } : {}) }
    },
    plugin: makePlanningAuthPlugin(opts),
  }
  return adapter
}

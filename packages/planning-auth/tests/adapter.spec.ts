import { describe, expect, test } from 'bun:test'
import { AppType, makeBasicContext, type BasicConfig } from '@owlmeans/context'
import { AssigneeKind, FieldsInvalid, mentionHelper, TYPE_MAX, type PlanningService } from '@owlmeans/planning'
import { appendPlanningService, makeMemoryPlanningStore } from '@owlmeans/server-planning'
import { makePlanningAuth, makePlanningAuthPlugin } from '../src/index.js'

const boot = async () => {
  const ctx = appendPlanningService(makeBasicContext<BasicConfig>({ ready: false, service: 'auth-tests', type: AppType.Backend, services: {} }), {
    store: makeMemoryPlanningStore(), plugins: [makePlanningAuthPlugin()],
  })
  await ctx.configure().init()
  return ctx.planning() as PlanningService
}
describe('@owlmeans/planning-auth — optional identity integration', () => {
  test('provider plus subject is stable across nickname and group-name changes', async () => {
    const planning = await boot(), p = planning.for({ entityId: 'organization-1' })
    const auth = makePlanningAuth({ planning: () => p, provider: 'external-oidc' })
    const actor = await auth.assigneeFor({ externalId: 'subject-1', nickname: 'Alice' })
    const again = await auth.assigneeFor({ externalId: 'subject-1', nickname: 'Changed display name' })
    expect(again.id).toBe(actor.id)
    expect(again.kind).toBe(AssigneeKind.Human)
    const collision = await auth.assigneeFor({ externalId: 'subject-2', nickname: 'ALICE' })
    expect(collision.id).not.toBe(actor.id)
    expect(collision.nickname.toLowerCase()).not.toBe('alice')
    const team = await auth.teamFor({ externalId: 'group-1', name: 'Editors' })
    expect((await auth.teamFor({ externalId: 'group-1', name: 'Renamed editors' })).id).toBe(team.id)
    expect(team.externalId).toBe('external-oidc:group-1')
    expect(await p.teams.members(team.id!)).toEqual([])
  })
  test('trusted scope resolves a human reporter and a non-human default assignee per organization', async () => {
    const planning = await boot(), p = planning.for({ entityId: 'organization-1' })
    const adapter = makePlanningAuth({ planning: () => p, defaultAssignee: { externalId: 'agent-runner', nickname: 'agent-runner' } })
    const scope = await adapter.scopeFor({ entityId: 'organization-1', profileId: 'app:user-1', channel: 'web' })
    const reporter = await p.assignees.get(scope.assigneeId!), assignee = await p.assignees.get(scope.defaultAssigneeId!)
    expect(reporter.authentication).toEqual({ provider: 'owlmeans', externalId: 'app:user-1' })
    expect(assignee.kind).toBe(AssigneeKind.NonHuman)
    const concurrent = await Promise.all(Array.from({ length: 5 }, () => adapter.scopeFor(scope)))
    expect(new Set(concurrent.map(row => row.assigneeId)).size).toBe(1)
    const other = makePlanningAuth({ planning: () => planning.for({ entityId: 'organization-2' }), defaultAssignee: { externalId: 'agent-runner', nickname: 'agent-runner' } })
    const separate = await other.scopeFor({ entityId: 'organization-2', profileId: 'app:user-1' })
    expect(separate.assigneeId).not.toBe(scope.assigneeId)
    expect(separate.defaultAssigneeId).not.toBe(scope.defaultAssigneeId)
  })
  test('nicknameOf names a person only when their assignee is created', async () => {
    const planning = await boot(), p = planning.for({ entityId: 'organization-1' })
    const asked: string[] = []
    const names: Record<string, string> = { 'app:user-1': '  Alice Smith  ', 'app:user-2': 'alice smith' }
    const adapter = makePlanningAuth({ planning: () => p, nicknameOf: async scope => {
      asked.push(scope.profileId!)
      return names[scope.profileId!]
    } })
    const first = await adapter.scopeFor({ entityId: 'organization-1', profileId: 'app:user-1' })
    expect((await p.assignees.get(first.assigneeId!)).nickname).toBe('Alice Smith')
    names['app:user-1'] = 'Renamed in the provider'
    const again = await adapter.scopeFor({ entityId: 'organization-1', profileId: 'app:user-1' })
    expect(again.assigneeId).toBe(first.assigneeId)
    expect((await p.assignees.get(again.assigneeId!)).nickname).toBe('Alice Smith')
    expect(asked).toEqual(['app:user-1'])
    // A name another person already carries is kept apart by the subject suffix, never shared.
    const namesake = await adapter.scopeFor({ entityId: 'organization-1', profileId: 'app:user-2' })
    const second = await p.assignees.get(namesake.assigneeId!)
    expect(namesake.assigneeId).not.toBe(first.assigneeId)
    expect(second.nickname).toBe(`alice smith-${encodeURIComponent('app:user-2')}`)
    expect(second.authentication).toEqual({ provider: 'owlmeans', externalId: 'app:user-2' })
    // Parallel first requests of one person still resolve to one assignee; no name falls back to the subject.
    const concurrent = await Promise.all(Array.from({ length: 3 }, () => adapter.scopeFor({ entityId: 'organization-1', profileId: 'app:user-3' })))
    expect(new Set(concurrent.map(row => row.assigneeId)).size).toBe(1)
    expect((await p.assignees.get(concurrent[0].assigneeId!)).nickname).toBe('user-app:user-3')
  })
  test('a scope that sees its own people alone adds a namesake of a hidden one, and joins one person of two circles', async () => {
    const planning = await boot(), entityId = 'club'
    const circle = (own: string) => makePlanningAuth({ planning: () => planning.for({ entityId, participants: { field: 'circles', own, sees: [own] } }) })
    const [readers, bakers] = [circle('readers'), circle('bakers')]
    const alice = await readers.assigneeFor({ externalId: 'subject-1', nickname: 'Alice' })
    const namesake = await bakers.assigneeFor({ externalId: 'subject-2', nickname: 'Alice' })
    expect(namesake.nickname).toBe('Alice-subject-2')
    const joined = await bakers.assigneeFor({ externalId: 'subject-1', nickname: 'Al' })
    expect([joined.id, joined.fields]).toEqual([alice.id, { circles: ['bakers'] }])
    expect((await planning.for({ entityId }).assignees.get(alice.id!)).fields).toEqual({ circles: ['readers', 'bakers'] })
  })
  test('nicknameOf falls back to the subject nickname when it fails or answers no usable name', async () => {
    const planning = await boot(), p = planning.for({ entityId: 'organization-1' })
    const answers: Record<string, () => unknown> = {
      'app:failing': () => { throw new Error('provider down') },
      'app:blank': () => '   ',
      'app:none': () => undefined,
      'app:symbolic': () => 42,
      'app:long': () => `${'n'.repeat(140)}`,
    }
    const adapter = makePlanningAuth({ planning: () => p, nicknameOf: scope => answers[scope.profileId!]() as string | undefined })
    const nicknameOf = async (profileId: string) =>
      (await p.assignees.get((await adapter.scopeFor({ entityId: 'organization-1', profileId })).assigneeId!)).nickname
    expect(await nicknameOf('app:failing')).toBe('user-app:failing')
    expect(await nicknameOf('app:blank')).toBe('user-app:blank')
    expect(await nicknameOf('app:none')).toBe('user-app:none')
    expect(await nicknameOf('app:symbolic')).toBe('user-app:symbolic')
    expect(await nicknameOf('app:long')).toBe('n'.repeat(128))
    // The name is the person's alone: the default assignee keeps its own; a userId-only scope is named too.
    const named = makePlanningAuth({ planning: () => p, defaultAssignee: { externalId: 'agent-runner', nickname: 'agent-runner' }, nicknameOf: () => 'Bob' })
    const scope = await named.scopeFor({ entityId: 'organization-1', userId: 'user-only' })
    expect((await p.assignees.get(scope.defaultAssigneeId!)).nickname).toBe('agent-runner')
    expect((await p.assignees.get(scope.assigneeId!)).nickname).toBe('Bob')
    // Without the option the subject nickname stays the default.
    const bare = makePlanningAuth({ planning: () => p })
    expect((await p.assignees.get((await bare.scopeFor({ entityId: 'organization-1', profileId: 'app:bare' })).assigneeId!)).nickname).toBe('user-app:bare')
  })
  test('a name is cut until its key fits too; a name the store refuses falls back to the subject', async () => {
    const planning = await boot(), p = planning.for({ entityId: 'organization-1' })
    const answers: Record<string, string> = {
      // NFKC spells each as 18 characters, lower-casing each as 2: the key outgrows the name.
      'app:ligature': '\uFDFA'.repeat(TYPE_MAX), 'app:dotted': '\u0130'.repeat(TYPE_MAX), 'app:refused': 'Refused name',
    }
    const facade = { ...p, assignees: { ...p.assignees, create: async (draft: Parameters<typeof p.assignees.create>[0]) => {
      if (draft.nickname === 'Refused name') throw new FieldsInvalid('nickname:refused')
      return await p.assignees.create(draft)
    } } } as typeof p
    const adapter = makePlanningAuth({ planning: () => facade, nicknameOf: scope => answers[scope.profileId!] })
    const assigneeOf = async (profileId: string) =>
      await p.assignees.get((await adapter.scopeFor({ entityId: 'organization-1', profileId })).assigneeId!)
    const ligature = await assigneeOf('app:ligature')
    expect([...ligature.nickname].length).toBe(7)
    expect([...ligature.nicknameKey].length).toBeLessThanOrEqual(TYPE_MAX)
    const dotted = await assigneeOf('app:dotted')
    expect([...mentionHelper.nicknameKey(dotted.nickname)].length).toBeLessThanOrEqual(TYPE_MAX)
    expect([...dotted.nickname].length).toBe(TYPE_MAX / 2)
    expect((await assigneeOf('app:refused')).nickname).toBe('user-app:refused')
    // A long subject and its namesake both fit, each under its own subject.
    const long = `app:${'x'.repeat(200)}`
    const subject = await makePlanningAuth({ planning: () => p }).assigneeFor({ externalId: long, nickname: `user-${long}` })
    expect([...subject.nickname].length).toBe(TYPE_MAX)
    const namesake = await makePlanningAuth({ planning: () => p }).assigneeFor({ externalId: `${long}y`, nickname: subject.nickname })
    expect(namesake.id).not.toBe(subject.id)
    expect([...namesake.nickname].length).toBeLessThanOrEqual(TYPE_MAX)
    expect(namesake.nickname.endsWith('xxy')).toBe(true)
  })
})

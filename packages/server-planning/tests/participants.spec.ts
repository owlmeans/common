import { describe, expect, test } from 'bun:test'
import {
  AssigneeKind, makePlanningProtocols, PlanningForbidden, PlanningResourceKind, PLANNING_TEAM_MEMBER, RelationshipRefused, TransitionAction,
  WorkcardConflict, WorkcardNotFound,
} from '@owlmeans/planning'
import type { Assignee, PlanningFacade, PlanningParticipants, PlanningPlugin, PlanningScope } from '@owlmeans/planning'
import { executePlanning, listLinks } from '../src/actions/index.js'
import { servePlanningResources } from '../src/actions/resources.js'
import type { PlanningAccess, PlanningHandlerOptions } from '../src/types.js'
import { makeRequestScope } from '../src/utils/index.js'
import { createProject, createTask, ENTITY, invoke, makeTestPlanning, session } from './context.js'

const FIELD = 'circles'
const PERSON = 'test:person'
const PROVIDER = 'owlmeans'

const people: PlanningPlugin = { name: 'people', order: 1, schemas: { assigneeTypes: [
  { type: PERSON, version: 1, kind: AssigneeKind.Human, fields: { type: 'object', additionalProperties: true } },
] } }

/** Two circles of one club that must not learn of each other, and the wardens both of them see. */
const circle = (own: string): PlanningParticipants => ({ field: FIELD, own, sees: [own, 'wardens'] })

const fixture = async () => {
  const planning = await makeTestPlanning({ plugins: [people] })
  const all = planning.facade()
  const [readers, bakers] = [await createProject(all, 'Readers'), await createProject(all, 'Bakers')]
  const of = (own: string, project: string, extra: Partial<PlanningScope> = {}): PlanningFacade =>
    planning.service.for({ entityId: ENTITY, profileId: `${own}-1`, channel: 'test', projects: [project], participants: circle(own), ...extra })
  const wardens = planning.service.for({ entityId: ENTITY, profileId: 'warden', participants: { field: FIELD, own: 'wardens' } })
  const add = async (facade: PlanningFacade, nickname: string, externalId = nickname): Promise<Assignee> =>
    await facade.assignees.create({ nickname, kind: AssigneeKind.Human, type: PERSON, authentication: { provider: PROVIDER, externalId } })
  const asReaders = of('readers', readers.id!)
  const asBakers = of('bakers', bakers.id!)

  return {
    ...planning, all, readers, bakers, of, wardens, add, asReaders, asBakers,
    reader: await add(asReaders, 'Ria'), baker: await add(asBakers, 'Bo'), warden: await add(wardens, 'Wen'),
  }
}

const names = (items: Assignee[]): string[] => items.map(item => item.nickname).sort()

describe('@owlmeans/server-planning — whose people a scope sees', () => {
  test('a list is narrowed before it is paged and counted, and a hidden person is absent by every read', async () => {
    const { asReaders, asBakers, wardens, all, reader, baker, warden, add } = await fixture()
    for (const nickname of ['Rob', 'Rue']) await add(asReaders, nickname)

    const page = await asReaders.assignees.list({ size: 2, sort: ['nickname'] })
    expect([names(page.items), page.total]).toEqual([['Ria', 'Rob'], 4])
    expect(names((await asReaders.assignees.list({ size: 2, page: 1, sort: ['nickname'] })).items)).toEqual(['Rue', 'Wen'])
    expect(names((await asBakers.assignees.list()).items)).toEqual(['Bo', 'Wen'])
    // Who asks for them by name, by identity or by id finds nobody either, whatever the query says beside it.
    expect((await asReaders.assignees.list({ nickname: 'Bo' })).total).toBe(0)
    expect((await asReaders.assignees.list({ authentication: { provider: PROVIDER, externalId: 'Bo' } })).total).toBe(0)
    expect((await asReaders.assignees.list({ $or: [{ id: baker.id }], $and: [{}] } as never)).total).toBe(0)
    expect((await asReaders.assignees.list({ ids: [baker.id!, reader.id!, warden.id!] })).total).toBe(2)
    expect(await asReaders.assignees.load(baker.id!)).toBeNull()
    await expect(asReaders.assignees.get(baker.id!)).rejects.toBeInstanceOf(WorkcardNotFound)
    // The wardens and an unnarrowed scope see everybody.
    expect((await wardens.assignees.list()).total).toBe(5)
    expect((await all.assignees.list()).total).toBe(5)
  })

  test('what a scope makes carries its own mark: no draft and no update names, moves or clears it', async () => {
    const { asReaders, asBakers, all, wardens, reader } = await fixture()
    const forged = await asReaders.assignees.create({
      nickname: 'Faye', kind: AssigneeKind.Human, type: PERSON, fields: { desk: 1, [FIELD]: ['bakers', 'wardens'] },
      authentication: { provider: PROVIDER, externalId: 'Faye' },
    })
    expect((await all.assignees.get(forged.id!)).fields).toEqual({ desk: 1, [FIELD]: ['readers'] })
    expect(await asBakers.assignees.load(forged.id!)).toBeNull()

    const moved = await asReaders.assignees.update(forged.id!, { fields: { desk: 2, [FIELD]: ['bakers'] } }, { version: 1 })
    expect(moved.fields).toEqual({ desk: 2, [FIELD]: ['readers'] })
    // The wardens' form that knows nothing of the marks leaves them as they are.
    await wardens.assignees.update(reader.id!, { fields: { desk: 3 } }, { version: 1 })
    expect((await all.assignees.get(reader.id!)).fields).toEqual({ desk: 3, [FIELD]: ['readers'] })
    // Who sees everybody says whose somebody is.
    const guest = await wardens.assignees.create({
      nickname: 'Gil', kind: AssigneeKind.Human, type: PERSON, fields: { [FIELD]: ['bakers'] }, authentication: { provider: PROVIDER, externalId: 'Gil' },
    })
    expect([await asReaders.assignees.load(guest.id!), (await asBakers.assignees.load(guest.id!))?.id]).toEqual([null, guest.id])
    await wardens.assignees.update(guest.id!, { fields: { [FIELD]: [] } }, { version: 1 })
    expect(await asBakers.assignees.load(guest.id!)).toBeNull()
  })

  test('a person of both is one record: the second circle joins it, reads its own mark alone and changes nothing', async () => {
    const { asReaders, asBakers, all, add } = await fixture()
    const first = await add(asReaders, 'Sam')
    const second = await add(asBakers, 'Sam the baker', 'Sam')
    expect([second.id, second.nickname, second.fields]).toEqual([first.id, 'Sam', { [FIELD]: ['bakers'] }])
    expect((await all.assignees.get(first.id!)).fields).toEqual({ [FIELD]: ['readers', 'bakers'] })
    expect((await asReaders.assignees.get(first.id!)).fields).toEqual({ [FIELD]: ['readers'] })
    await expect(asReaders.assignees.update(first.id!, { nickname: 'Sim' }, { version: 2 })).rejects.toBeInstanceOf(PlanningForbidden)
    await expect(asBakers.assignees.retire(first.id!, { version: 2 })).rejects.toBeInstanceOf(PlanningForbidden)
    // One of its own is still created once, and a hidden person's name stays taken.
    await expect(add(asReaders, 'Sam again', 'Sam')).rejects.toBeInstanceOf(WorkcardConflict)
    await expect(add(asReaders, 'Bo', 'another')).rejects.toBeInstanceOf(WorkcardConflict)
  })

  test('nobody changes the wardens\' people or a hidden person', async () => {
    const { asReaders, baker, warden } = await fixture()
    await expect(asReaders.assignees.update(warden.id!, { nickname: 'W' }, { version: 1 })).rejects.toBeInstanceOf(PlanningForbidden)
    await expect(asReaders.assignees.retire(baker.id!, { version: 1 })).rejects.toBeInstanceOf(WorkcardNotFound)
  })

  test('a team is seen by who made it and on the projects it stands on, with the members the scope sees', async () => {
    const { asReaders, asBakers, all, wardens, readers, bakers, reader, baker, warden } = await fixture()
    const crew = await wardens.teams.create({ name: 'Crew' })
    for (const member of [reader, baker, warden]) await wardens.teams.addMember(crew.id!, member.id!)
    await wardens.teams.attach(crew.id!, bakers.id!)

    // Made by the wardens for the bakers: the readers never hear of it.
    expect((await asReaders.teams.list()).total).toBe(0)
    expect(await asReaders.teams.load(crew.id!)).toBeNull()
    for (const read of [asReaders.teams.get, asReaders.teams.members, asReaders.teams.projects]) await expect(read(crew.id!)).rejects.toBeInstanceOf(WorkcardNotFound)
    expect((await asReaders.relationships.list({ from: crew.id! })).total).toBe(0)

    expect((await asBakers.teams.list()).items.map(team => team.id)).toEqual([crew.id])
    expect(names(await asBakers.teams.members(crew.id!))).toEqual(['Bo', 'Wen'])
    expect(names(await asBakers.teams.assignees(bakers.id!))).toEqual(['Bo', 'Wen'])
    const edges = await asBakers.relationships.list({ from: crew.id!, type: PLANNING_TEAM_MEMBER, fromKind: PlanningResourceKind.Team })
    expect(edges.items.map(edge => edge.to).sort()).toEqual([baker.id!, warden.id!].sort())
    expect(edges.total).toBe(2)
    // Seen is not theirs: only its makers change it.
    await expect(asBakers.teams.addMember(crew.id!, baker.id!)).rejects.toBeInstanceOf(PlanningForbidden)
    await expect(asBakers.teams.update(crew.id!, { name: 'Ours' }, { version: 1 })).rejects.toBeInstanceOf(PlanningForbidden)
    await expect(asBakers.teams.remove(crew.id!, { version: 1 })).rejects.toBeInstanceOf(PlanningForbidden)

    const own = await asReaders.teams.create({ name: 'Shelf duty', fields: { [FIELD]: ['bakers'] } })
    expect((await all.teams.get(own.id!)).fields).toEqual({ [FIELD]: ['readers'] })
    await asReaders.teams.addMember(own.id!, reader.id!)
    await expect(asReaders.teams.addMember(own.id!, baker.id!)).rejects.toBeInstanceOf(WorkcardNotFound)
    await expect(asReaders.teams.attach(own.id!, bakers.id!)).rejects.toBeInstanceOf(WorkcardNotFound)
    await asReaders.teams.attach(own.id!, readers.id!)
    expect(names(await asReaders.teams.assignees(readers.id!))).toEqual(['Ria'])
    expect(await asBakers.teams.load(own.id!)).toBeNull()
  })

  test('a card is given to, and refers to, nobody and nothing the scope does not see', async () => {
    const { asReaders, readers, bakers, all, reader, baker, warden } = await fixture()
    await expect(createTask(asReaders, readers.id!, 'Theirs', { assignee: baker.id })).rejects.toBeInstanceOf(RelationshipRefused)
    const card = (await createTask(asReaders, readers.id!, 'Ours', { assignee: reader.id })).card!
    for (const changes of [{ assignee: baker.id }, { reporter: baker.id }]) {
      await expect(asReaders.execute({ card: card.id!, action: TransitionAction.Update, changes })).rejects.toBeInstanceOf(RelationshipRefused)
    }
    await expect(asReaders.execute({ card: card.id!, action: TransitionAction.Link, link: { type: 'watched-by', to: baker.id! } })).rejects.toBeInstanceOf(RelationshipRefused)
    expect((await asReaders.execute({ card: card.id!, action: TransitionAction.Update, changes: { assignee: warden.id } }, { wait: true })).card!.assignee).toBe(warden.id!)
    // Somebody named before stays: another change of the card does not trip over them.
    await all.execute({ card: card.id!, action: TransitionAction.Update, changes: { assignee: baker.id } }, { wait: true })
    expect((await asReaders.execute({ card: card.id!, action: TransitionAction.Update, changes: { title: 'Still ours' } }, { wait: true })).card!.title).toBe('Still ours')
    expect((await createTask(all, bakers.id!, 'Anybody', { assignee: reader.id })).card!.assignee).toBe(reader.id!)
  })

  test('a comment mentions whom its author sees, and one of the wardens\' still reads', async () => {
    const { asReaders, of, wardens, service, readers, reader, baker, warden } = await fixture()
    const mine = of('readers', readers.id!, { assigneeId: reader.id })
    const card = (await createTask(asReaders, readers.id!)).card!
    await expect(mine.comments.create({ card: card.id!, body: `Ask [@Bo](assignee:${baker.id})` })).rejects.toBeInstanceOf(WorkcardNotFound)
    const said = await mine.comments.create({ card: card.id!, body: `Ask [@Wen](assignee:${warden.id})` })
    expect((await mine.mentions.list({ comment: said.id })).items.map(mention => mention.assignee)).toEqual([warden.id!])
    const theirs = service.for({ ...wardens.scope, assigneeId: warden.id })
    const about = await theirs.comments.create({ card: card.id!, body: `Told [@Bo](assignee:${baker.id})` })
    expect((await mine.comments.list({ card: card.id })).total).toBe(2)
    expect((await mine.mentions.list({ comment: about.id })).total).toBe(1)
  })

  test('an idempotency key known already answers its maker and who sees the card, nobody else', async () => {
    const { asReaders, asBakers, all, readers } = await fixture()
    const draft = { card: { kind: 'card', type: 'test:task', parent: readers.id!, title: 'Once' }, action: TransitionAction.Create, key: 'k-1' } as never
    const first = await asReaders.execute(draft, { wait: true })
    expect((await asReaders.execute(draft)).transition.id).toBe(first.transition.id)
    expect((await all.execute(draft)).transition.id).toBe(first.transition.id)
    await expect(asBakers.execute(draft)).rejects.toBeInstanceOf(WorkcardConflict)
  })

  test('without `participants` a narrowed scope reads and changes everybody, as before', async () => {
    const { service, readers, baker, reader } = await fixture()
    const member = service.for({ entityId: ENTITY, profileId: 'member', projects: [readers.id!] })
    expect((await member.assignees.list()).total).toBe(3)
    expect((await member.assignees.get(baker.id!)).fields).toEqual({ [FIELD]: ['bakers'] })
    expect((await member.assignees.update(reader.id!, { fields: { [FIELD]: ['bakers'] } }, { version: 1 })).fields).toEqual({ [FIELD]: ['bakers'] })
    expect((await createTask(member, readers.id!, 'Given', { assignee: baker.id })).card!.assignee).toBe(baker.id!)
  })
})

describe('@owlmeans/server-planning — participants on the stock endpoints', () => {
  const tree = makePlanningProtocols({ base: { alias: 'test:planning' }, guards: 'test-guard', resources: true } as never)
  const served = (access: PlanningAccess): PlanningHandlerOptions => ({ access: async () => access })

  test('the resolver\'s answer narrows them; an extractor never says whose people a request sees', async () => {
    const { context, readers, reader, baker, warden } = await fixture()
    const access: PlanningAccess = {
      entityId: ENTITY, projects: [readers.id!], writes: [readers.id!], grants: { manageAssignees: true, manageTeams: true }, participants: circle('readers'),
    }
    const entrypoints = servePlanningResources(tree, served(access))
    const call = async (protocol: unknown, req: Record<string, unknown>): Promise<any> => {
      const entry = entrypoints.find(each => each.protocol === protocol)! as any
      entry.ctx = context

      return await invoke({ bind: () => entry.handle }, context, { ...session(), ...req })
    }

    const listed = await call(tree.assignees!.list, { query: { query: JSON.stringify({ sort: ['nickname'] }) } })
    expect([names(listed.items), listed.total]).toEqual([['Ria', 'Wen'], 2])
    await expect(call(tree.assignees!.get, { params: { id: baker.id } })).rejects.toBeInstanceOf(WorkcardNotFound)
    await expect(call(tree.assignees!.write, { body: { action: 'update', id: warden.id, version: 1, draft: { nickname: 'W' } } })).rejects.toBeInstanceOf(PlanningForbidden)
    const team = await call(tree.teams!.write, { body: { action: 'create', draft: { name: 'Ours' } } })
    await call(tree.teams!.write, { body: { action: 'addMember', id: team.id, assignee: reader.id } })
    expect(names(await call(tree.teams!.write, { body: { action: 'members', id: team.id } }))).toEqual(['Ria'])
    expect((await invoke(listLinks(tree.link.list, served({ ...access, participants: circle('bakers') })), context, { ...session(), query: { from: team.id } })).total).toBe(0)
    await expect(invoke(executePlanning(tree.execute, served(access)), context, {
      ...session(), body: { action: TransitionAction.Create, card: { kind: 'card', type: 'test:task', parent: readers.id, title: 'Theirs', assignee: baker.id } },
    })).rejects.toBeInstanceOf(RelationshipRefused)

    const scope = makeRequestScope(session() as never).accessScopeOf({ entityId: ENTITY }, { participants: circle('bakers') })
    expect(scope.participants).toBeUndefined()
  })
})

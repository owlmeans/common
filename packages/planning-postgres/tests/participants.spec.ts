import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { AssigneeKind } from '@owlmeans/planning'
import type { Assignee, PlanningFacade, PlanningPlugin, Workcard } from '@owlmeans/planning'
import { createBranch, planningConformancePlugin } from '@owlmeans/server-planning/conformance'

import type { Booted } from './context.js'
import { gate, makeSuite } from './context.js'

/**
 * Whose people and teams a scope sees (`PlanningScope.participants`), against a real database: the marks stand in a list
 * inside a `jsonb` column, so a list narrowed by them is only as good as the statement they are translated to.
 */
const FIELD = 'circles'
const PERSON = 'test:circle-person'
const ENTITY = 'club'

const people: PlanningPlugin = { name: 'people', order: 1, schemas: { assigneeTypes: [
  { type: PERSON, version: 1, kind: AssigneeKind.Human, fields: { type: 'object', additionalProperties: true } },
] } }

const suite = makeSuite('participants')
const names = (items: Assignee[]): string[] => items.map(item => item.nickname).sort()

describe('@owlmeans/planning-postgres — whose people a scope sees', () => {
  if (gate.skip) {
    test.skip(gate.reason ?? 'postgres gate closed', () => {})

    return
  }

  let booted: Booted

  beforeAll(async () => { booted = await suite.boot({ plugins: [planningConformancePlugin, people] }) })
  afterAll(async () => { await suite.teardown() })

  const project = async (title: string): Promise<Workcard> => await createBranch(booted.facade(ENTITY), title)
  const add = async (facade: PlanningFacade, nickname: string): Promise<Assignee> => await facade.assignees.create({
    nickname, kind: AssigneeKind.Human, type: PERSON, authentication: { provider: 'owlmeans', externalId: nickname },
  })

  test('people and teams are narrowed by their marks before the page is cut and counted', async () => {
    const [readers, bakers] = [await project('Readers'), await project('Bakers')]
    const of = (own: string, id: string): PlanningFacade => booted.service.for({
      entityId: ENTITY, profileId: `${own}-1`, channel: 'test', projects: [id], participants: { field: FIELD, own, sees: [own, 'wardens'] },
    })
    const wardens = booted.service.for({ entityId: ENTITY, profileId: 'warden', participants: { field: FIELD, own: 'wardens' } })
    const [asReaders, asBakers] = [of('readers', readers.id!), of('bakers', bakers.id!)]
    for (const nickname of ['Ria', 'Rob', 'Rue']) await add(asReaders, nickname)
    const baker = await add(asBakers, 'Bo')
    await add(wardens, 'Wen')

    const page = await asReaders.assignees.list({ size: 2, sort: ['nickname'] })
    expect([names(page.items), page.total]).toEqual([['Ria', 'Rob'], 4])
    expect(names((await asReaders.assignees.list({ size: 2, page: 1, sort: ['nickname'] })).items)).toEqual(['Rue', 'Wen'])
    expect(names((await asBakers.assignees.list()).items)).toEqual(['Bo', 'Wen'])
    expect((await asReaders.assignees.list({ nickname: 'Bo' })).total).toBe(0)
    expect(await asReaders.assignees.load(baker.id!)).toBeNull()
    expect((await wardens.assignees.list()).total).toBe(5)

    // A scope with no team of its own asks for none by an empty list of ids: nothing, and no error.
    expect((await asBakers.teams.list()).total).toBe(0)
    const crew = await wardens.teams.create({ name: 'Crew' })
    const own = await asReaders.teams.create({ name: 'Night readers' })
    expect((await asReaders.teams.list()).items.map(team => team.id)).toEqual([own.id])
    // One standing on their project is theirs to see, though the wardens made it.
    await wardens.teams.attach(crew.id!, bakers.id!)
    expect((await asBakers.teams.list()).items.map(team => team.id)).toEqual([crew.id])
    expect((await asReaders.teams.list()).total).toBe(1)
  }, 20_000)
})

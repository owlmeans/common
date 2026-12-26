import { describe, expect, test } from 'bun:test'
import { AssigneeKind, CommitState, PlanningResourceKind, TransitionAction, WorkcardConflict, WorkcardKind } from '@owlmeans/planning'
import type { PlanningPlugin } from '@owlmeans/planning'
import { createProject, createTask, ENTITY, makeTestPlanning, PROFILE, TASK } from './context.js'

describe('@owlmeans/server-planning — the executor', () => {
  test('a create mints the id, the code and seq 1, and answers a committed receipt', async () => {
    const { facade } = await makeTestPlanning()
    const planning = facade()
    const project = await createProject(planning)

    const receipt = await createTask(planning, project.id!)

    expect(project.code).toBe('test-project')
    expect(receipt.transition.seq).toBe(1)
    expect(receipt.transition.commit.state).toBe(CommitState.Committed)
    expect(receipt.transition.project).toBe(project.id)
    expect(receipt.transition.actor).toEqual({ profileId: PROFILE, channel: 'test' })
    expect(receipt.card!.id).toBe(receipt.transition.card)
    expect(receipt.card!.code).toMatch(/^T-[0-9A-Z]{5}$/)
    expect(receipt.card!.flows).toEqual({ 'test:task': 'todo', 'test:review': 'waiting' })
    expect(receipt.card!.entityId).toBe(ENTITY)
  })

  test('the same idempotency key appends once and answers the first receipt', async () => {
    const { facade } = await makeTestPlanning()
    const planning = facade()
    const project = await createProject(planning)
    const exec = {
      card: { kind: WorkcardKind.Card, type: TASK, parent: project.id!, title: 'Once' },
      action: TransitionAction.Create,
      key: 'import:1',
    }

    const first = await planning.execute(exec, { wait: true })
    const second = await planning.execute(exec, { wait: true })

    expect(second.transition.id).toBe(first.transition.id!)
    expect((await planning.cards.list({ parent: project.id, type: TASK })).total).toBe(1)
  })

  test('a link to an assignee is taken away the way it was made: neither names the kind, the rule does', async () => {
    const directory: PlanningPlugin = { name: 'directory', order: 1, schemas: { assigneeTypes: [
      { type: 'test:bot', version: 1, kind: AssigneeKind.NonHuman, fields: { type: 'object' } },
    ] } }
    const { facade } = await makeTestPlanning({ plugins: [directory] })
    const planning = facade()
    const project = await createProject(planning)
    const task = (await createTask(planning, project.id!)).card!
    const watcher = await planning.assignees.create({ nickname: 'watcher', type: 'test:bot', kind: AssigneeKind.NonHuman })
    const link = { type: 'watched-by', to: watcher.id! }

    await planning.execute({ card: task.id!, action: TransitionAction.Link, link: { ...link } }, { wait: true })
    const linked = await planning.relationships.list({ from: task.id, type: 'watched-by' })
    expect(linked.items.map(edge => [edge.to, edge.toKind])).toEqual([[watcher.id!, PlanningResourceKind.Assignee]])

    // Before, the bare unlink was read as one between two cards and refused `relationship-refused:kind:watched-by`.
    await planning.execute({ card: task.id!, action: TransitionAction.Unlink, link: { ...link } }, { wait: true })
    expect((await planning.relationships.list({ from: task.id, type: 'watched-by' })).total).toBe(0)

    // Named with another kind than the rule's, an unlink is refused as before; one of nothing is still absent.
    await planning.execute({ card: task.id!, action: TransitionAction.Link, link: { ...link } }, { wait: true })
    await expect(planning.execute({
      card: task.id!, action: TransitionAction.Unlink, link: { ...link, toKind: PlanningResourceKind.Workcard },
    }, { wait: true })).rejects.toThrow('relationship-refused:kind:watched-by')
    await expect(planning.execute({
      card: task.id!, action: TransitionAction.Unlink, link: { type: 'watched-by', to: 'nobody' },
    }, { wait: true })).rejects.toThrow('relationship-refused:absent:watched-by:nobody')
    expect((await planning.relationships.list({ from: task.id, type: 'watched-by' })).total).toBe(1)
  })

  test('a stale expectSeq is a WorkcardConflict and appends nothing', async () => {
    const { facade } = await makeTestPlanning()
    const planning = facade()
    const project = await createProject(planning)
    const task = (await createTask(planning, project.id!)).card!

    await planning.execute({ card: task.id!, action: TransitionAction.Update, changes: { title: 'Renamed' }, expectSeq: 1 }, { wait: true })

    await expect(planning.execute({
      card: task.id!, action: TransitionAction.Update, changes: { title: 'Again' }, expectSeq: 1,
    })).rejects.toBeInstanceOf(WorkcardConflict)
    expect((await planning.transitions.list({ card: task.id })).total).toBe(2)
    expect((await planning.cards.get(task.id!)).title).toBe('Renamed')
  })

  test('an update with the values the card already holds appends nothing', async () => {
    const { facade } = await makeTestPlanning()
    const planning = facade()
    const project = await createProject(planning)
    const task = (await createTask(planning, project.id!, 'Same', { fields: { area: 'user' } })).card!

    const receipt = await planning.execute({
      card: task.id!, action: TransitionAction.Update, changes: { title: 'Same', fields: { area: 'user' } },
    }, { wait: true })

    expect(receipt.transition.seq).toBe(1)
    expect((await planning.transitions.list({ card: task.id })).total).toBe(1)
  })
})

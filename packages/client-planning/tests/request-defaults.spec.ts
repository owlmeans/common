import { describe, expect, test } from 'bun:test'
import type { AbstractRequest } from '@owlmeans/entrypoint'
import { TransitionAction, WorkcardKind } from '@owlmeans/planning'
import { makePlanningFeed } from '../src/index.js'
import { STORY, makeSuite, protocols, tick } from './context.js'

/** The transport controls each call carried across the boundary, by alias. */
const recorder = () => {
  const seen: Array<Pick<AbstractRequest, 'alias' | 'poll' | 'retry' | 'query'>> = []
  const before = async (request: AbstractRequest): Promise<void> => {
    seen.push({ alias: request.alias, poll: request.poll, retry: request.retry, query: request.query })
  }
  return { seen, before }
}

describe('@owlmeans/client-planning — request defaults', () => {
  test('for(scope, request) merges the defaults into every call that facade makes', async () => {
    const { seen, before } = recorder()
    const suite = await makeSuite({ before })
    const project = await suite.project()
    const service = suite.client.planning()

    const polling = service.for(undefined, { poll: true })
    expect(service.for(undefined, { poll: true })).toBe(polling)
    expect(service.for()).not.toBe(polling)

    seen.length = 0
    await polling.cards.get(project.id!)
    await polling.cards.list({ parent: project.id })
    await service.for({}, { retry: false }).relationships.list({ from: project.id })
    await service.for().cards.get(project.id!)

    expect(seen.map(({ poll, retry }) => ({ poll, retry }))).toEqual([
      { poll: true, retry: undefined }, { poll: true, retry: undefined },
      { poll: undefined, retry: false }, { poll: undefined, retry: undefined },
    ])
  })

  test('a feed seeds with an ordinary read and reseeds on its interval as a poll', async () => {
    const { seen, before } = recorder()
    const suite = await makeSuite({ before })
    const project = await suite.project()

    seen.length = 0
    const feed = makePlanningFeed(suite.client, { query: { parent: project.id }, refresh: 20 })
    await feed.ready
    await tick(70)
    await feed.refresh()
    await feed.stop()

    const lists = seen.filter(call => call.alias === protocols.card.list.alias)
    expect(lists.length).toBeGreaterThanOrEqual(3)
    expect(lists[0].poll).toBeUndefined()
    expect(lists.slice(1, -1).every(call => call.poll === true)).toBe(true)
    expect(lists[lists.length - 1].poll).toBeUndefined()
  })

  test('the commit long poll and its fallback are never repeated by the transport', async () => {
    const { seen, before } = recorder()
    const suite = await makeSuite({ sync: false, poll: 1, before })
    const project = await suite.project()
    const receipt = await suite.planning.execute({
      card: { kind: WorkcardKind.Card, type: STORY, parent: project.id, title: 'Held' }, action: TransitionAction.Create,
    })

    seen.length = 0
    setTimeout(() => { void suite.store.flush() }, 200)
    await suite.planning.commits.wait(receipt.transition.id!, { timeout: 5_000 })

    const holds = seen.filter(call => call.alias === protocols.commit.get.alias && Number((call.query as { wait?: unknown }).wait) > 0)
    expect(holds.length).toBeGreaterThan(0)
    expect(holds.every(call => call.retry === false)).toBe(true)
  })
})

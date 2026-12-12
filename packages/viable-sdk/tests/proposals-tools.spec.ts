import { describe, expect, test } from 'bun:test'
import { z } from 'zod'
import { ApiStatusError } from '@owlmeans/api'
import {
  CONNECT_TOKEN_PREFIX, connect, ConnectHarness, ConnectLlm, ConnectTarget, TriageKind, VIABLE_FEATURE_TYPE, VIABLE_USER_STORY_TYPE,
  type ConnectProjectStatus, type ConnectProposalResult, type ConnectProposalsView, type ConnectRequestView,
} from '@owlmeans/viable-common'

import { makeRemoteConnectorApi } from '../src/api/remote.js'
import { ALWAYS_COLLECTED_ALIASES } from '../src/api/consts.local.js'
import { TOOL_DEADLINE_MS } from '../src/consts.js'
import { makeSdkContext } from '../src/context/index.js'
import { catalogue, catalogueHelper } from '../src/tools/catalogue.js'
import { PLATFORM_CATALOGUE, ToolHostKind } from '../src/tools/consts.js'
import { serverInstructions } from '../src/tools/mcp.js'
import { makeToolProfileModel } from '../src/tools/profile.js'
import { listingProfile } from '../src/tools/profile/listing.js'
import { ACCEPT_UNCONFIRMED, DISMISS_UNCONFIRMED, PROPOSALS_UNSUPPORTED } from '../src/tools/proposals/consts.js'
import type { ConnectorApi } from '../src/types.js'
import type { ToolDeps, ToolHost } from '../src/tools/types.js'
import { captureTransport } from './context.js'

/**
 * The card proposals of a request read beside a running card run: listed, accepted only with the person's yes (all
 * or picked cards, none started), dismissed only with it — and modify_project's question answer that shows the open
 * ones, while every other answer stays byte for byte what it was.
 */
const PROPOSAL_TOOLS = ['card_proposals', 'accept_card_proposals', 'dismiss_card_proposals']

const STATUS = { project: { id: 'p1', name: 'Pots', alias: 'pots', status: 'confirmed' }, agent: { locked: true } } as unknown as ConnectProjectStatus

const OPEN: ConnectProposalsView = {
  projectId: 'p1',
  proposals: [{
    messageId: 'm1',
    at: '2026-12-09T10:15:42.000Z',
    items: [
      { index: 0, type: VIABLE_FEATURE_TYPE, title: 'Invoice export', description: 'Export the invoices\n  of a month as CSV.' },
      { index: 1, type: VIABLE_USER_STORY_TYPE, title: 'Remind late payers' },
      { index: 2, title: 'Tidy the settings screen' },
    ],
  }],
}

const ACCEPTED: ConnectProposalResult = {
  messageId: 'm1', state: 'accepted', cards: [{ id: 'c7', code: 'FEAT-7', title: 'Invoice export' }],
}

const host = (patch: Partial<ToolHost> = {}): ToolHost => ({
  kind: ToolHostKind.Stdio, target: ConnectTarget.Cloud, llm: ConnectLlm.Cloud, harness: ConnectHarness.ClaudeCode,
  hasExecutor: false, ...patch,
})

const tool = (name: string) => catalogue.find(entry => entry.name === name)!

/** A fake platform: the request route answers as told, the proposal routes as told — or none at all. */
const fake = (opts: {
  request?: ConnectRequestView
  open?: ConnectProposalsView | 'missing'
  result?: ConnectProposalResult | 'missing'
  /** No `proposals` member: a host's own API written before it. */
  bare?: boolean
} = {}) => {
  const calls: Array<[string, unknown]> = []
  const answer = <T>(value: T | 'missing' | undefined, fallback: T): T => {
    if (value === 'missing') throw new ApiStatusError(404)
    return value ?? fallback
  }
  const api = {
    project: {
      status: async () => STATUS,
      request: async (id: string, prompt: string) => { calls.push(['request', { id, prompt }]); return opts.request! },
      ...(opts.bare === true
        ? {}
        : {
          proposals: {
            list: async (id: string) => { calls.push(['list', id]); return answer(opts.open, OPEN) },
            accept: async (id: string, messageId: string, body: unknown) => {
              calls.push(['accept', { id, messageId, body }])
              return answer(opts.result, ACCEPTED)
            },
            dismiss: async (id: string, messageId: string) => {
              calls.push(['dismiss', { id, messageId }])
              return answer(opts.result, { messageId, state: 'dismissed', cards: [] })
            },
          },
        }),
    },
  } as unknown as ConnectorApi

  return { api, calls }
}

const depsOf = (api: ConnectorApi, h: ToolHost = host()) => {
  const events: string[] = []
  let attached: string | null = 'p1'
  const deps = {
    api, host: h,
    session: async () => { events.push('session'); return { session: { id: 's1' } } },
    currentSession: () => null,
    attached: () => attached,
    attach: (projectId: string) => { events.push(`attach:${projectId}`); attached = projectId },
    log: () => undefined,
  } as unknown as ToolDeps

  return { deps, events }
}

describe('viable-sdk — the card proposal tools', () => {
  test('three tools of the open-ended change group, offered on every host, annotated by what they do', () => {
    const group = PLATFORM_CATALOGUE.capabilities.find(entry => entry.id === 'free-flight')!
    expect(group.tools).toEqual(expect.arrayContaining(PROPOSAL_TOOLS))
    for (const kind of [host(), host({ kind: ToolHostKind.Http }), host({ target: ConnectTarget.Local, hasExecutor: true })]) {
      const names = catalogueHelper.visibleTools(kind).map(entry => entry.name)
      expect(names).toEqual(expect.arrayContaining(PROPOSAL_TOOLS))
    }
    expect(tool('card_proposals').annotations.readOnlyHint).toBe(true)
    expect(tool('accept_card_proposals').annotations).toMatchObject({ readOnlyHint: false, destructiveHint: false, idempotentHint: true })
    expect(tool('dismiss_card_proposals').annotations).toMatchObject({ destructiveHint: true, idempotentHint: true })
    expect(Object.keys(tool('card_proposals').input)).toEqual(['projectId'])
    expect(Object.keys(tool('accept_card_proposals').input)).toEqual(['projectId', 'messageId', 'items', 'confirm'])
    expect(Object.keys(tool('dismiss_card_proposals').input)).toEqual(['projectId', 'messageId', 'confirm'])
    const items = tool('accept_card_proposals').input.items!
    expect([[0, 7], [8], [], [1.5]].map(value => z.safeParse(items, value).success)).toEqual([true, false, false, false])
  })

  test('card_proposals lists each card by index with its type and gist, and tells the model the person decides', async () => {
    const { api, calls } = fake()

    const answer = await tool('card_proposals').run({}, depsOf(api).deps)

    expect(calls).toEqual([['list', 'p1']])
    expect(answer.text).toContain('Proposal m1 · 2026-12-09 10:15 UTC · 3 card(s):')
    expect(answer.text).toContain('  0 · feature — Invoice export\n      Export the invoices of a month as CSV.')
    expect(answer.text).toContain('  1 · user story — Remind late payers')
    expect(answer.text).toContain('  2 · type decided when created — Tidy the settings screen')
    expect(answer.text).toContain('SHOW these proposals to the user')
    expect(answer.text).toContain('Never accept or dismiss on your own')
    expect(answer.structured).toEqual(OPEN as unknown as Record<string, unknown>)
  })

  test('none open, and a platform (or a host\'s API) older than the routes, each say so', async () => {
    const none = await tool('card_proposals').run({}, depsOf(fake({ open: { projectId: 'p1', proposals: [] } }).api).deps)
    expect([none.isError ?? false, none.text]).toEqual([false, 'No open card proposals.'])
    for (const api of [fake({ open: 'missing' }).api, fake({ bare: true }).api]) {
      const refused = await tool('card_proposals').run({}, depsOf(api).deps)
      expect([refused.isError, refused.text]).toEqual([true, PROPOSALS_UNSUPPORTED])
    }
  })

  test('accept without the person\'s yes files nothing and opens nothing', async () => {
    const { api, calls } = fake()
    const { deps, events } = depsOf(api)
    for (const confirm of [undefined, false]) {
      const refused = await tool('accept_card_proposals').run({ messageId: 'm1', confirm }, deps)
      expect([refused.isError, refused.text]).toEqual([true, ACCEPT_UNCONFIRMED])
    }
    expect([calls, events]).toEqual([[], []])
    expect(ACCEPT_UNCONFIRMED).toContain('only after they agreed')
  })

  test('accept with confirm opens the session first, sends only the picks, and answers the cards — none started', async () => {
    const { api, calls } = fake()
    const { deps, events } = depsOf(api)

    const picked = await tool('accept_card_proposals').run({ messageId: 'm1', items: [0, 2], confirm: true }, deps)
    const every = await tool('accept_card_proposals').run({ messageId: 'm1', confirm: true }, deps)

    expect(events.slice(0, 2)).toEqual(['attach:p1', 'session'])
    expect(calls).toEqual([
      ['accept', { id: 'p1', messageId: 'm1', body: { items: [0, 2] } }],
      ['accept', { id: 'p1', messageId: 'm1', body: {} }],
    ])
    expect(picked.text).toBe([
      'Created 1 card(s) as the user\'s own — none started:',
      '  FEAT-7 — Invoice export',
      'next: card_status { "cardId": "c7" } — run_card starts one once the user agrees',
    ].join('\n'))
    expect(every.structured).toEqual({ projectId: 'p1', ...ACCEPTED })
  })

  test('a URL-configured host holds no session: accept goes straight to the route', async () => {
    const { api, calls } = fake()
    const { deps, events } = depsOf(api, host({ kind: ToolHostKind.Http }))

    await tool('accept_card_proposals').run({ messageId: 'm1', confirm: true }, deps)

    expect([events, calls.map(([name]) => name)]).toEqual([[], ['accept']])
  })

  test('accept of a dismissed proposal, of one another accept is filing, and on an older platform', async () => {
    const dismissed = await tool('accept_card_proposals')
      .run({ messageId: 'm1', confirm: true }, depsOf(fake({ result: { messageId: 'm1', state: 'dismissed', cards: [] } }).api).deps)
    expect(dismissed.text).toBe('Nothing was created: proposal m1 was dismissed.')
    const filing = await tool('accept_card_proposals')
      .run({ messageId: 'm1', confirm: true }, depsOf(fake({ result: { messageId: 'm1', state: 'open', cards: [] } }).api).deps)
    expect(filing.text).toContain('do not accept it again')
    for (const api of [fake({ result: 'missing' }).api, fake({ bare: true }).api]) {
      const refused = await tool('accept_card_proposals').run({ messageId: 'm1', confirm: true }, depsOf(api).deps)
      expect([refused.isError, refused.text]).toEqual([true, PROPOSALS_UNSUPPORTED])
    }
  })

  test('dismiss needs the person\'s no as confirm; an accepted proposal stays accepted', async () => {
    const { api, calls } = fake()
    const refused = await tool('dismiss_card_proposals').run({ messageId: 'm1' }, depsOf(api).deps)
    expect([refused.isError, refused.text, calls]).toEqual([true, DISMISS_UNCONFIRMED, []])

    const done = await tool('dismiss_card_proposals').run({ messageId: 'm1', confirm: true }, depsOf(api).deps)
    expect([done.text, calls]).toEqual(['Proposal m1 dismissed; nothing was created.', [['dismiss', { id: 'p1', messageId: 'm1' }]]])
    expect(done.structured).toEqual({ projectId: 'p1', messageId: 'm1', state: 'dismissed', cards: [] })

    const kept = await tool('dismiss_card_proposals').run({ messageId: 'm1', confirm: true }, depsOf(fake({ result: ACCEPTED }).api).deps)
    expect(kept.text).toBe('Not dismissed: proposal m1 was already accepted. Its cards:\n  FEAT-7 — Invoice export')
  })
})

describe('viable-sdk — modify_project shows the proposals of a request read beside a running card', () => {
  const QUESTION: ConnectRequestView = { kind: TriageKind.Question }

  test('a question answer appends the open proposals and what to do with them', async () => {
    const { api, calls } = fake({ request: QUESTION })

    const answer = await tool('modify_project').run({ prompt: 'Also add CSV export' }, depsOf(api).deps)

    expect(calls).toEqual([['request', { id: 'p1', prompt: 'Also add CSV export' }], ['list', 'p1']])
    expect(answer.text).toContain('Open card proposals (1)')
    expect(answer.text).toContain('  0 · feature — Invoice export')
    expect(answer.text).toContain('accept_card_proposals { "messageId": …')
    expect(answer.structured).toEqual({ project: STATUS, request: QUESTION, proposals: OPEN.proposals })
  })

  test('none open, an older platform, a host API without proposals: byte for byte the answer without them', async () => {
    const plain = await tool('modify_project').run({ prompt: 'x' }, depsOf(fake({ request: QUESTION, bare: true }).api).deps)
    const none: ConnectProposalsView = { projectId: 'p1', proposals: [] }
    for (const open of [none, 'missing' as const]) {
      const same = await tool('modify_project').run({ prompt: 'x' }, depsOf(fake({ request: QUESTION, open }).api).deps)
      expect(same).toEqual(plain)
    }
    expect(plain.structured).toEqual({ project: STATUS, request: QUESTION })
  })

  test('a fix or filed cards never read proposals', async () => {
    for (const kind of [TriageKind.Fix, TriageKind.Card]) {
      const { api, calls } = fake({ request: { kind, cards: [] } })
      await tool('modify_project').run({ prompt: 'x' }, depsOf(api).deps)
      expect(calls.map(([name]) => name)).toEqual(['request'])
    }
  })

  test('the request tools and the instructions say a request beside a running card proposes, never files', () => {
    for (const name of ['modify_project', 'modify_project_with_files']) {
      expect([name, tool(name).description.includes('PROPOSED as cards (card_proposals) — never filed')]).toEqual([name, true])
    }
    expect(serverInstructions({ host: host() })).toContain('accept_card_proposals files only the cards the user confirms')
  })
})

describe('viable-sdk — the proposal routes over HTTP and under a listing profile', () => {
  test('each member addresses its route with only the named fields; an accept is always collected', async () => {
    const context = await makeSdkContext({ apiUrl: 'http://127.0.0.1:9', token: `${CONNECT_TOKEN_PREFIX}offline_test_token` })
    const calls = captureTransport(context, () => ({}))
    const api = makeRemoteConnectorApi(context)

    await api.project.proposals!.list('p1')
    await api.project.proposals!.accept('p1', 'm1', { items: [1], extra: 'x' } as never)
    await api.project.proposals!.accept('p1', 'm1', {})
    await api.project.proposals!.dismiss('p1', 'm1')

    expect(calls.map(call => [call.alias, call.path, call.body ?? null, call.timeout])).toEqual([
      [connect.project.proposals.list, '/connect/project/:id/proposals', null, TOOL_DEADLINE_MS],
      [connect.project.proposals.accept, '/connect/project/:id/proposals/:messageId/accept', { items: [1] }, TOOL_DEADLINE_MS],
      [connect.project.proposals.accept, '/connect/project/:id/proposals/:messageId/accept', {}, TOOL_DEADLINE_MS],
      // A POST without a body crosses as an empty one.
      [connect.project.proposals.dismiss, '/connect/project/:id/proposals/:messageId/dismiss', {}, TOOL_DEADLINE_MS],
    ])
    expect(ALWAYS_COLLECTED_ALIASES.has(connect.project.proposals.accept)).toBe(true)
  })

  test('a listing presents the proposals by id and index — never when they were made', async () => {
    const model = makeToolProfileModel(listingProfile)
    const listed = model.presentationOf('card_proposals')!
    const presented = listed.present!(OPEN, {})
    expect(z.object(listed.output).safeParse(presented).success).toBe(true)
    expect(presented).toEqual({
      projectId: 'p1',
      proposals: [{ messageId: 'm1', items: [
        { index: 0, type: VIABLE_FEATURE_TYPE, title: 'Invoice export', description: 'Export the invoices\n  of a month as CSV.' },
        { index: 1, type: VIABLE_USER_STORY_TYPE, title: 'Remind late payers' },
        { index: 2, title: 'Tidy the settings screen' },
      ] }],
    })
    for (const name of ['accept_card_proposals', 'dismiss_card_proposals']) {
      const entry = model.presentationOf(name)!
      const result = entry.present!({ projectId: 'p1', ...ACCEPTED }, { messageId: 'm1' })
      expect([name, z.object(entry.output).safeParse(result).success]).toEqual([name, true])
      expect(result).toEqual({ projectId: 'p1', ...ACCEPTED })
    }
    const request = model.presentationOf('modify_project')!
    const answered = request.present!({ project: STATUS, request: { kind: TriageKind.Question }, proposals: OPEN.proposals }, {})
    expect(z.object(request.output).safeParse(answered).success).toBe(true)
    expect((answered as { proposals: unknown[] }).proposals).toHaveLength(1)
  })
})

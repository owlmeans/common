import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { mkdirSync, mkdtempSync, rmSync, truncateSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Readable } from 'node:stream'
import { ApiStatusError } from '@owlmeans/api'
import { ResilientError } from '@owlmeans/error'
import { IntrinsicStatus, TransitionAction, WorkcardKind, type TransitionExecution, type Workcard } from '@owlmeans/planning'
import {
  CONNECT_TOKEN_PREFIX, connect, ConnectHarness, ConnectLlm, ConnectTarget, MATERIALS_BATCH_LIMITS, MATERIALS_BATCH_POLICIES,
  MaterialRemoval, MaterialStatus, MaterialsBatchKind, MaterialsBatchState, VIABLE_USER_STORY_TYPE, type MaterialsBatchView,
} from '@owlmeans/viable-common'

import { makeRemoteConnectorApi } from '../src/api/remote.js'
import { TOOL_DEADLINE_MS } from '../src/consts.js'
import { makeSdkContext } from '../src/context/index.js'
import { BATCHES_UNSUPPORTED, CARD_FILES_READ } from '../src/tools/batches/consts.js'
import { CARD_REFERENCES_MARKED, CARD_REFERENCES_UNMARKED } from '../src/tools/cards/consts.js'
import { catalogue, catalogueHelper } from '../src/tools/catalogue.js'
import { PLATFORM_CATALOGUE, ToolHostKind } from '../src/tools/consts.js'
import { serverInstructions } from '../src/tools/mcp.js'
import { renderPlatform } from '../src/tools/platform.js'
import { refusalHelper } from '../src/tools/refusal.js'
import type { ConnectorApi } from '../src/types.js'
import type { ToolDeps, ToolHost } from '../src/tools/types.js'
import { captureTransport, type CapturedCall } from './context.js'

/**
 * A work card's files: attached from this machine (stdio hosts only), read and taken off on every host;
 * and the card writes that mark the card's text to be read for its links at its start.
 */
const UPLOADS = ['attach_card_files', 'modify_project_with_files', 'steer_agent_with_files']
const EVERYWHERE = ['card_materials', 'remove_card_file']

const host = (patch: Partial<ToolHost> = {}): ToolHost => ({
  kind: ToolHostKind.Stdio, target: ConnectTarget.Cloud, llm: ConnectLlm.Cloud, harness: ConnectHarness.ClaudeCode,
  hasExecutor: false, ...patch,
})

const offered = (h: ToolHost): string[] => catalogueHelper.visibleTools(h).map(tool => tool.name)

const tool = (name: string) => catalogue.find(entry => entry.name === name)!

const CARD = {
  id: 'c1', kind: WorkcardKind.Card, type: VIABLE_USER_STORY_TYPE, code: 'US-1', parent: 'p1', parents: ['p1'],
  title: 'Checkout', description: 'Like https://example.com/checkout', status: 'planned', intrinsic: IntrinsicStatus.Planned,
  fields: {}, seq: 2, head: 2,
}

const viewOf = (patch: Partial<MaterialsBatchView> = {}): MaterialsBatchView => ({
  id: 'b1', kind: MaterialsBatchKind.Card, ownerId: 'c1', state: MaterialsBatchState.Sealed, readReferences: true, files: 1, bytes: 15, rejected: 0,
  entries: [{ path: 'brief.md', name: 'brief.md', size: 15, status: MaterialStatus.Received }],
  ...patch,
} as MaterialsBatchView)

/** What the platform answers for a batch's upload session. */
const sessionOf = (kind: MaterialsBatchKind, files: unknown[] = [], status = 'open') => ({
  id: 'b1', status, policy: { ...MATERIALS_BATCH_POLICIES[kind] }, files, totals: { files: 0, bytes: 0 },
  createdAt: '2026-11-29T10:00:00.000Z', updatedAt: '2026-11-29T10:00:00.000Z',
})

const bytesOf = async (body: unknown): Promise<string> => {
  const chunks: Buffer[] = []
  for await (const chunk of body as Readable) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk as Uint8Array))

  return Buffer.concat(chunks).toString('utf8')
}

describe('viable-sdk — a work card\'s files, offered where they can work', () => {
  test('attaching only where the disk is read and never fully local; reading and taking off on every host', () => {
    const cases: Array<[string, ToolHost, boolean]> = [
      ['stdio local + cloud', host({ target: ConnectTarget.Local, hasExecutor: true }), true],
      ['stdio cloud + cloud', host(), true],
      ['stdio cloud + local', host({ llm: ConnectLlm.Local }), true],
      ['stdio local + local', host({ target: ConnectTarget.Local, llm: ConnectLlm.Local, hasExecutor: true }), false],
      ['hosted cloud + cloud', host({ kind: ToolHostKind.Http }), false],
      ['hosted cloud + local', host({ kind: ToolHostKind.Http, llm: ConnectLlm.Local }), false],
    ]
    for (const [name, h, upload] of cases) {
      const names = offered(h)
      expect([name, UPLOADS.map(one => names.includes(one))]).toEqual([name, UPLOADS.map(() => upload)])
      expect([name, EVERYWHERE.filter(one => !names.includes(one))]).toEqual([name, []])
      // The instructions and describe_platform name the uploads only where they are offered.
      const instructions = serverInstructions({ host: h })
      const platform = renderPlatform(PLATFORM_CATALOGUE, h)
      expect([name, UPLOADS.map(one => new RegExp(`\\b${one}\\b`).test(instructions))]).toEqual([name, UPLOADS.map(() => upload)])
      expect([name, UPLOADS.map(one => new RegExp(`\\b${one}\\b`).test(platform))]).toEqual([name, UPLOADS.map(() => upload)])
      expect([name, instructions.includes('card_materials, remove_card_file')]).toEqual([name, true])
    }
  })

  test('the groups: a card\'s files with the files, the requests with files with free flight; annotated by kind', () => {
    const groupOf = (name: string) => PLATFORM_CATALOGUE.capabilities.find(group => group.tools.includes(name))?.id
    expect(['attach_card_files', 'card_materials', 'remove_card_file', 'modify_project_with_files', 'steer_agent_with_files'].map(groupOf))
      .toEqual(['materials', 'materials', 'materials', 'free-flight', 'free-flight'])
    expect(PLATFORM_CATALOGUE.pipelines.find(pipeline => pipeline.id === 'free flight')!.startedBy)
      .toEqual(['modify_project', 'modify_project_with_files', 'rename_project', 'repair_card'])

    expect(tool('card_materials').annotations.readOnlyHint).toBe(true)
    expect(tool('remove_card_file').annotations).toEqual({ readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false })
    for (const name of UPLOADS) expect([name, tool(name).annotations.destructiveHint, tool(name).annotations.idempotentHint]).toEqual([name, false, false])
    // Read when the card STARTS, disposed of after use — what the descriptions say.
    for (const name of ['attach_card_files', 'card_materials']) expect([name, tool(name).description.includes(CARD_FILES_READ)]).toEqual([name, true])
    expect(tool('create_card').description).toContain('read when the card STARTS')
    expect(tool('update_card').description).toContain('read when the card STARTS')
    expect(tool('modify_project_with_files').description).toContain('spends credits')
    expect(tool('remove_card_file').input).toHaveProperty('confirm')
  })
})

describe('viable-sdk — attach_card_files over the remote connector', () => {
  let dir: string

  beforeAll(() => {
    dir = mkdtempSync(join(tmpdir(), 'viable-sdk-card-files-'))
    writeFileSync(join(dir, 'brief.md'), '# The checkout')
    mkdirSync(join(dir, 'shots'))
    writeFileSync(join(dir, 'shots', 'cart.svg'), '<svg xmlns="http://www.w3.org/2000/svg"/>')
    // Sparse: past the per-file limit without writing twelve megabytes.
    writeFileSync(join(dir, 'film.mp4'), '')
    truncateSync(join(dir, 'film.mp4'), MATERIALS_BATCH_LIMITS[MaterialsBatchKind.Card].fileBytes + 1)
  })
  afterAll(() => { rmSync(dir, { recursive: true, force: true }) })

  /** The remote API over a captured platform answering the planning reads and the batch routes. */
  const platform = async (opts: { card?: Record<string, unknown>, refuse?: Error, missing?: string[] } = {}) => {
    const context = await makeSdkContext({ apiUrl: 'http://127.0.0.1:9', token: `${CONNECT_TOKEN_PREFIX}offline_test_token` })
    const card = { ...CARD, ...opts.card }
    const received: Record<string, string> = {}
    const calls = captureTransport(context, async (call: CapturedCall) => {
      if (opts.missing?.includes(call.alias) === true) throw new ApiStatusError(404)
      if (call.path.startsWith('/planning/cards')) {
        return call.path.endsWith(':id') ? card : { items: [card], total: 1, page: 0 }
      }
      switch (call.alias) {
        case connect.project.batches.open:
          if (opts.refuse != null) throw opts.refuse
          return viewOf({ state: MaterialsBatchState.Open, entries: [] })
        case connect.project.batches.state: return sessionOf(MaterialsBatchKind.Card)
        case connect.project.batches.file: {
          const path = call.query.path as string
          received[path] = await bytesOf(call.body)
          return { files: [{ id: `f-${path}`, path, name: path.split('/').at(-1), size: received[path]!.length, status: 'accepted' }] }
        }
        case connect.project.batches.seal: return sessionOf(MaterialsBatchKind.Card, [], 'sealed')
        case connect.project.batches.view: return viewOf()
        default: throw new Error(`unexpected platform call ${call.alias}`)
      }
    })

    return { api: makeRemoteConnectorApi(context), calls, received }
  }

  const depsOf = (api: ConnectorApi): ToolDeps => ({
    api, host: host(), dir,
    session: async () => { throw new Error('no session needed') },
    currentSession: () => null,
    attached: () => 'p1',
    attach: () => undefined,
    log: () => undefined,
  })

  const batchCalls = (calls: CapturedCall[]) => calls.filter(call => call.alias.startsWith('viable:manager-api:connect:'))

  test('refused files reported before anything is sent; the batch opened for the card, each file streamed, sealed', async () => {
    const { api, calls, received } = await platform()
    const result = await tool('attach_card_files').run({ card: 'us-1', paths: ['brief.md', 'shots', 'film.mp4', 'gone.txt'] }, depsOf(api))

    expect(result.isError).not.toBe(true)
    expect(batchCalls(calls).map(call => call.alias)).toEqual([
      connect.project.batches.open, connect.project.batches.state, connect.project.batches.file, connect.project.batches.file,
      connect.project.batches.seal, connect.project.batches.view,
    ])
    const open = calls.find(call => call.alias === connect.project.batches.open)!
    // The card by id; its text points at a page, so it is read at its start too — nothing else crosses.
    expect([open.path, open.body, open.timeout]).toEqual(['/connect/project/:id/batches', { kind: 'card', card: 'c1', readReferences: true }, TOOL_DEADLINE_MS])
    expect(calls.filter(call => call.alias === connect.project.batches.file).map(call => call.path))
      .toEqual(['/connect/project/batches/:id/file', '/connect/project/batches/:id/file'])
    expect(received).toEqual({ 'brief.md': '# The checkout', 'shots/cart.svg': '<svg xmlns="http://www.w3.org/2000/svg"/>' })
    expect(result.text).toContain('2 accepted, 1 refused before sending, 1 not readable here')
    expect(result.text).toContain('film.mp4 — over the limits (50 files, 12 MiB each, 50 MiB in all)')
    expect(result.text).toContain('The files are attached to card US-1.')
    expect(result.text).toContain('files of card US-1: 1 usable · sealed')
    expect(result.text).toContain('read when the card STARTS')
    expect(result.structured).toMatchObject({ projectId: 'p1', card: { id: 'c1', code: 'US-1' }, pending: false, sealed: true, batch: viewOf() })
  })

  test('a card whose text points at nothing is opened without switching its references; nothing admissible sends nothing', async () => {
    const plain = await platform({ card: { description: 'Just a checkout.' } })
    await tool('attach_card_files').run({ card: 'c1', paths: ['brief.md'] }, depsOf(plain.api))
    expect(plain.calls.find(call => call.alias === connect.project.batches.open)!.body).toEqual({ kind: 'card', card: 'c1' })

    const none = await platform()
    const result = await tool('attach_card_files').run({ card: 'c1', paths: ['film.mp4', 'gone.txt'] }, depsOf(none.api))
    expect(result.isError).toBe(true)
    expect(result.text).toContain('Nothing was attached')
    expect(none.calls).toEqual([])
  })

  test('a running or completed card is refused in words, nothing sent; an older platform says so', async () => {
    for (const [status, words] of [['in-progress', 'The card is running'], ['completed', 'Reset it first']] as const) {
      const refused = Object.assign(new ResilientError('MaterialsBatchLockedError', `materials-batch:locked:${status}`), { httpStatus: 409 })
      const { api, calls } = await platform({ refuse: refused })
      const thrown = await tool('attach_card_files').run({ card: 'c1', paths: ['brief.md'] }, depsOf(api)).catch((e: unknown) => e)
      expect(refusalHelper.refusalPhrase(thrown)).toContain(words)
      expect(calls.some(call => call.alias === connect.project.batches.file)).toBe(false)
    }

    const old = await platform({ missing: [connect.project.batches.open] })
    const result = await tool('attach_card_files').run({ card: 'c1', paths: ['brief.md'] }, depsOf(old.api))
    expect([result.isError, result.text]).toEqual([true, `${BATCHES_UNSUPPORTED} Nothing was sent.`])
  })
})

describe('viable-sdk — card_materials and remove_card_file', () => {
  /** A fake connector: planning answers the card, the batch members are recorded and answered as told. */
  const fake = (opts: { batch?: MaterialsBatchView | null, files?: unknown[], missing?: boolean, withoutMembers?: boolean } = {}) => {
    const calls: Array<[string, unknown]> = []
    const batch = opts.batch === undefined ? viewOf() : opts.batch
    const api = {
      planning: {
        cards: {
          load: async (id: string) => id === 'c1' ? CARD : null,
          list: async () => ({ items: [CARD], total: 1, page: 0 }),
        },
      },
      cards: {
        ...(opts.withoutMembers === true ? {} : {
          materials: {
            get: async (projectId: string, cardId: string) => {
              calls.push(['get', { projectId, cardId }])
              if (opts.missing === true) throw new ApiStatusError(404)
              return { batch }
            },
          },
        }),
      },
      ...(opts.withoutMembers === true ? {} : {
        batches: {
          open: async (projectId: string, body: unknown) => { calls.push(['open', { projectId, body }]); return viewOf({ state: MaterialsBatchState.Open }) },
          state: async (id: string) => { calls.push(['state', id]); return sessionOf(MaterialsBatchKind.Card, opts.files ?? []) },
          remove: async (id: string, file: string) => { calls.push(['remove', { id, file }]); return sessionOf(MaterialsBatchKind.Card) },
          seal: async (id: string) => { calls.push(['seal', id]); return sessionOf(MaterialsBatchKind.Card, [], 'sealed') },
          view: async (id: string) => { calls.push(['view', id]); return viewOf({ files: 0, entries: [{ path: 'brief.md', name: 'brief.md', size: 15, status: MaterialStatus.Removed, reason: MaterialRemoval.Used }] }) },
        },
      }),
    } as unknown as ConnectorApi

    return { api, calls }
  }

  const depsOf = (api: ConnectorApi): ToolDeps => ({
    api, host: host({ kind: ToolHostKind.Http }),
    session: async () => { throw new Error('none') }, currentSession: () => null,
    attached: () => 'p1', attach: () => undefined, log: () => undefined,
  })

  test('card_materials: state, files, the text\'s references switch, the ledger, the documents — and when it is read', async () => {
    const view = viewOf({
      rejected: 1,
      entries: [
        { path: 'shots/cart.png', name: 'cart.png', size: 9, status: 'catalogued', purpose: 'screenshot', description: 'The cart page.' },
        { path: 'tool.exe', name: 'tool.exe', size: 4, status: 'rejected', reason: 'executable' },
      ],
      ledger: {
        version: 1,
        links: [{ id: 'l1', url: 'https://example.com/checkout', normalized: 'x', intents: ['content'], own: true, origin: 'card', status: 'fetched', folder: 'links/01-checkout', files: 1 }],
        research: [], packages: [{ name: 'stripe', origin: 'card', verdict: 'genuine', status: 'verified' }],
      },
      generated: [{ path: 'docs/materials/cards/US-1/references/checkout.md', title: 'Checkout', kind: 'reference-summary' }],
    } as Partial<MaterialsBatchView>)
    const { api, calls } = fake({ batch: view })
    const result = await tool('card_materials').run({ card: 'US-1' }, depsOf(api))

    expect(calls).toEqual([['get', { projectId: 'p1', cardId: 'c1' }]])
    expect(result.text).toContain('files of card US-1: 1 usable, 1 rejected · sealed')
    expect(result.text).toContain('shots/cart.png · screenshot · catalogued — The cart page.')
    expect(result.text).toContain('tool.exe · not classified yet · rejected (a program or a compiled binary)')
    expect(result.text).toContain('state: closed for files — read when the card starts')
    expect(result.text).toContain('its text: read for links')
    expect(result.text).toContain('link fetched · https://example.com/checkout · links/01-checkout · 1 file(s)')
    expect(result.text).toContain('package stripe · verified · genuine')
    expect(result.text).toContain('docs/materials/cards/US-1/references/checkout.md · reference-summary · Checkout')
    expect(result.text).toContain(CARD_FILES_READ)
    expect(result.structured).toEqual({ projectId: 'p1', card: { id: 'c1', code: 'US-1' }, batch: view })

    const nothing = await tool('card_materials').run({ card: 'US-1' }, depsOf(fake({ batch: null }).api))
    expect(nothing.text).toContain('Card US-1 carries no files')
    const used = await tool('card_materials').run({ card: 'US-1' }, depsOf(fake({ batch: viewOf({ state: 'disposed', disposedAt: '2026-11-29T12:00:00.000Z' } as Partial<MaterialsBatchView>) }).api))
    expect(used.text).toContain('disposed at 2026-11-29T12:00:00.000Z: only the card\'s web assets and Markdown documents were kept.')
  })

  test('card_materials on an older platform, or a connector without the members, says so', async () => {
    for (const api of [fake({ missing: true }).api, fake({ withoutMembers: true }).api]) {
      const result = await tool('card_materials').run({ card: 'US-1' }, depsOf(api))
      expect([result.isError, result.text]).toEqual([true, BATCHES_UNSUPPORTED])
    }
  })

  test('remove_card_file: nothing without confirm; a path the card does not carry opens nothing', async () => {
    const { api, calls } = fake()
    const unconfirmed = await tool('remove_card_file').run({ card: 'US-1', path: 'brief.md' }, depsOf(api))
    expect([unconfirmed.isError, unconfirmed.text.startsWith('Not done.')]).toEqual([true, true])
    expect(calls).toEqual([])

    const absent = await tool('remove_card_file').run({ card: 'US-1', path: 'other.md', confirm: true }, depsOf(api))
    expect(absent.isError).toBe(true)
    expect(absent.text).toContain('Card US-1 has no file other.md')
    expect(calls.map(([name]) => name)).toEqual(['get'])
  })

  test('remove_card_file: the batch re-opened, the file taken out by its upload id, sealed again, the batch answered', async () => {
    const { api, calls } = fake({ files: [{ id: 'f7', path: 'brief.md', name: 'brief.md', size: 15, status: 'accepted' }] })
    const result = await tool('remove_card_file').run({ card: 'US-1', path: './brief.md', confirm: true }, depsOf(api))

    expect(calls).toEqual([
      ['get', { projectId: 'p1', cardId: 'c1' }],
      ['open', { projectId: 'p1', body: { kind: 'card', card: 'c1' } }],
      ['state', 'b1'], ['remove', { id: 'b1', file: 'f7' }], ['seal', 'b1'], ['view', 'b1'],
    ])
    expect(result.text).toContain('Removed brief.md from card US-1.')
    expect(result.structured).toMatchObject({ projectId: 'p1', card: { id: 'c1', code: 'US-1' }, removed: 'brief.md' })
  })

  test('remove_card_file: a file the upload does not hold is said so — and the batch is closed again all the same', async () => {
    const { api, calls } = fake({ batch: viewOf({ entries: [{ path: 'brief.md', name: 'brief.md', size: 15, status: MaterialStatus.Received }] }) })
    const result = await tool('remove_card_file').run({ card: 'US-1', path: 'brief.md', confirm: true }, depsOf(api))

    expect(result.isError).toBe(true)
    expect(calls.map(([name]) => name)).toEqual(['get', 'open', 'state', 'seal'])
  })
})

describe('viable-sdk — a card\'s text read for its links at its start', () => {
  const fake = (opts: { references?: 'missing' | Error | 'absent' } = {}) => {
    const executed: TransitionExecution[] = []
    const references: Array<[string, string, unknown]> = []
    const board = new Map<string, Workcard>([['c1', CARD as unknown as Workcard]])
    const api = {
      cards: {
        ...(opts.references === 'absent' ? {} : {
          references: async (projectId: string, cardId: string, body: unknown) => {
            references.push([projectId, cardId, body])
            if (opts.references === 'missing') throw new ApiStatusError(404)
            if (opts.references instanceof Error) throw opts.references
            return { batch: viewOf({ entries: [] }) }
          },
        }),
      },
      planning: {
        cards: {
          load: async (id: string) => board.get(id) ?? null,
          list: async () => ({ items: [...board.values()], total: board.size, page: 0 }),
        },
        execute: async (exec: TransitionExecution) => {
          executed.push(exec)
          if (exec.action === TransitionAction.Create) {
            const filed = { ...CARD, ...(exec.card as object), id: 'new-1', code: 'US-9' } as unknown as Workcard
            board.set('new-1', filed)
            return { transition: {}, card: filed }
          }
          return { transition: {}, card: board.get(exec.card as string) ?? null }
        },
      },
    } as unknown as ConnectorApi

    return { api, executed, references }
  }

  const depsOf = (api: ConnectorApi): ToolDeps => ({
    api, host: host(), session: async () => ({ session: { id: 's1' } }) as never, currentSession: () => null,
    attached: () => 'p1', attach: () => undefined, log: () => undefined,
  })

  test('create_card: the references switch only when the text holds a link or a "search online" request', async () => {
    const { api, references } = fake()
    const plain = await tool('create_card').run({ type: 'user-story', title: 'Invoices', description: 'Monthly invoices.' }, depsOf(api))
    expect(references).toEqual([])
    expect(plain.text).not.toContain(CARD_REFERENCES_MARKED)

    const linked = await tool('create_card').run({ type: 'user-story', title: 'Invoices', description: 'Like https://example.com/invoice' }, depsOf(api))
    const cued = await tool('create_card').run({ type: 'feature', title: 'Search online for invoice rules' }, depsOf(api))
    expect(references).toEqual([['p1', 'new-1', { readReferences: true }], ['p1', 'new-1', { readReferences: true }]])
    expect(linked.text).toContain(CARD_REFERENCES_MARKED)
    expect(cued.text).toContain(CARD_REFERENCES_MARKED)
    // Nothing else of the answer changes: the same structured keys as a card without links.
    expect(Object.keys(linked.structured!).sort()).toEqual(Object.keys(plain.structured!).sort())
  })

  test('update_card: only a new text with a link marks it; proposals alone never do', async () => {
    const { api, references } = fake()
    await tool('update_card').run({ cardId: 'US-1', title: 'Checkout again' }, depsOf(api))
    expect(references).toEqual([])
    const answer = await tool('update_card').run({ cardId: 'US-1', description: 'See https://example.com/new-checkout' }, depsOf(api))
    expect(references).toEqual([['p1', 'c1', { readReferences: true }]])
    expect(answer.text).toBe(`Card US-1 updated.\n${CARD_REFERENCES_MARKED}`)
  })

  test('an older platform is ignored silently; a refusal is a note, never a failed write; no member, no call', async () => {
    const old = fake({ references: 'missing' })
    const silent = await tool('create_card').run({ type: 'user-story', title: 'Invoices', description: 'https://example.com/x' }, depsOf(old.api))
    expect([silent.isError, silent.text.includes('Note:'), old.references.length]).toEqual([undefined, false, 1])

    const refusing = fake({ references: Object.assign(new ResilientError('MaterialsBatchLockedError', 'materials-batch:locked:in-progress'), { httpStatus: 409 }) })
    const noted = await tool('update_card').run({ cardId: 'US-1', description: 'https://example.com/x' }, depsOf(refusing.api))
    expect(noted.isError).not.toBe(true)
    expect(noted.text).toContain(CARD_REFERENCES_UNMARKED)
    expect(noted.text).toContain('The card is running')
    expect(refusing.executed).toHaveLength(1)

    const without = fake({ references: 'absent' })
    const answer = await tool('create_card').run({ type: 'user-story', title: 'Invoices', description: 'https://example.com/x' }, depsOf(without.api))
    expect(answer.text).not.toContain(CARD_REFERENCES_MARKED)
  })
})

describe('viable-sdk — the batch and card-material routes over HTTP', () => {
  test('each member addresses its route with only the named fields and its deadline', async () => {
    const context = await makeSdkContext({ apiUrl: 'http://127.0.0.1:9', token: `${CONNECT_TOKEN_PREFIX}offline_test_token` })
    const calls = captureTransport(context, () => ({}))
    const api = makeRemoteConnectorApi(context)

    await api.batches!.open('p1', { kind: MaterialsBatchKind.Card, card: 'c1', readReferences: true, extra: 'x' } as never)
    await api.batches!.open('p1', { kind: MaterialsBatchKind.Request })
    await api.batches!.state('b1')
    await api.batches!.remove('b1', 'f1')
    await api.batches!.seal('b1')
    await api.batches!.view('b1')
    await api.cards.materials!.get('p1', 'c1')
    await api.cards.materials!.read('p1', 'c1', 'brief.md')
    await api.cards.references!('p1', 'c1', { readReferences: true, extra: 'x' } as never)

    expect(calls.map(call => [call.alias, call.path, call.body ?? null, call.timeout])).toEqual([
      [connect.project.batches.open, '/connect/project/:id/batches', { kind: 'card', card: 'c1', readReferences: true }, TOOL_DEADLINE_MS],
      [connect.project.batches.open, '/connect/project/:id/batches', { kind: 'request' }, TOOL_DEADLINE_MS],
      [connect.project.batches.state, '/connect/project/batches/:id', null, TOOL_DEADLINE_MS],
      [connect.project.batches.remove, '/connect/project/batches/:id/file/:file', null, TOOL_DEADLINE_MS],
      [connect.project.batches.seal, '/connect/project/batches/:id/seal', {}, TOOL_DEADLINE_MS],
      [connect.project.batches.view, '/connect/project/batches/:id/view', null, TOOL_DEADLINE_MS],
      [connect.cards.materials.get, '/connect/project/:id/cards/:cardId/materials', null, TOOL_DEADLINE_MS],
      [connect.cards.materials.read, '/connect/project/:id/cards/:cardId/materials/content', null, TOOL_DEADLINE_MS],
      [connect.cards.references, '/connect/project/:id/cards/:cardId/references', { readReferences: true }, TOOL_DEADLINE_MS],
    ])
    expect(calls[7]!.query).toEqual({ path: 'brief.md' })
  })
})

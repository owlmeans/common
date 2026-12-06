import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { mkdtempSync, rmSync, truncateSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Readable } from 'node:stream'
import { ApiStatusError } from '@owlmeans/api'
import {
  CONNECT_CALL_HEADER, CONNECT_TOKEN_PREFIX, connect, ConnectHarness, ConnectLlm, ConnectTarget, MATERIALS_BATCH_LIMITS,
  MATERIALS_BATCH_POLICIES, MaterialsBatchKind, ProjectNotFound, TriageKind, type ConnectProjectStatus, type ConnectRequestView,
} from '@owlmeans/viable-common'

import { ALWAYS_COLLECTED_ALIASES } from '../src/api/consts.local.js'
import { makeRemoteConnectorApi } from '../src/api/remote.js'
import { TOOL_DEADLINE_MS } from '../src/consts.js'
import { makeSdkContext } from '../src/context/index.js'
import { BATCHES_UNSUPPORTED } from '../src/tools/batches/consts.js'
import { catalogue } from '../src/tools/catalogue.js'
import { ToolHostKind } from '../src/tools/consts.js'
import { requestToolOf } from '../src/tools/request.js'
import type { ConnectorApi } from '../src/types.js'
import type { ToolDeps, ToolHost } from '../src/tools/types.js'
import { captureTransport, type CapturedCall } from './context.js'

/**
 * Free flight with files — a request and a steering message carrying files from this machine — and
 * modify_project preferring the route that reads a request's references, falling back on an older platform.
 */
const STATUS = { project: { id: 'p1', name: 'Pots', alias: 'pots', status: 'confirmed' }, agent: { locked: true } } as unknown as ConnectProjectStatus

const host = (patch: Partial<ToolHost> = {}): ToolHost => ({
  kind: ToolHostKind.Stdio, target: ConnectTarget.Cloud, llm: ConnectLlm.Cloud, harness: ConnectHarness.ClaudeCode,
  hasExecutor: false, ...patch,
})

const tool = (name: string) => catalogue.find(entry => entry.name === name)!

const callIdOf = (call: CapturedCall): string => String(call.headers?.[CONNECT_CALL_HEADER] ?? '')

const bytesOf = async (body: unknown): Promise<string> => {
  const chunks: Buffer[] = []
  for await (const chunk of body as Readable) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk as Uint8Array))

  return Buffer.concat(chunks).toString('utf8')
}

describe('viable-sdk — modify_project_with_files and steer_agent_with_files over the remote connector', () => {
  let dir: string

  beforeAll(() => {
    dir = mkdtempSync(join(tmpdir(), 'viable-sdk-request-files-'))
    writeFileSync(join(dir, 'cart.svg'), '<svg xmlns="http://www.w3.org/2000/svg"/>')
    // Sparse: past the per-file limit without writing twelve megabytes.
    writeFileSync(join(dir, 'film.mp4'), '')
    truncateSync(join(dir, 'film.mp4'), MATERIALS_BATCH_LIMITS[MaterialsBatchKind.Request].fileBytes + 1)
  })
  afterAll(() => { rmSync(dir, { recursive: true, force: true }) })

  const platform = async (opts: { missing?: string[], rejected?: boolean, llm?: ConnectLlm } = {}) => {
    const context = await makeSdkContext({
      apiUrl: 'http://127.0.0.1:9', token: `${CONNECT_TOKEN_PREFIX}offline_test_token`, ...(opts.llm != null ? { llm: opts.llm } : {}),
    })
    let kind = MaterialsBatchKind.Request
    const received: Record<string, string> = {}
    const calls = captureTransport(context, async (call: CapturedCall) => {
      if (opts.missing?.includes(call.alias) === true) throw new ApiStatusError(404)
      switch (call.alias) {
        case connect.project.batches.open:
          kind = (call.body as { kind: MaterialsBatchKind }).kind
          return { id: `${kind}-1`, kind, ownerId: `${kind}-1`, state: 'open', readReferences: false, files: 0, bytes: 0, rejected: 0, entries: [] }
        case connect.project.batches.state:
          return { id: `${kind}-1`, status: 'open', policy: { ...MATERIALS_BATCH_POLICIES[kind] }, files: [], totals: { files: 0, bytes: 0 } }
        case connect.project.batches.file: {
          const path = call.query.path as string
          received[path] = await bytesOf(call.body)
          return { files: [{ id: `f-${path}`, path, name: path, size: received[path]!.length, status: opts.rejected === true ? 'rejected' : 'accepted', ...(opts.rejected === true ? { reason: 'dangerous' } : {}) }] }
        }
        case connect.project.batches.seal: return { id: `${kind}-1`, status: 'sealed', files: [] }
        case connect.project.requestWithMaterials: return { kind: TriageKind.Fix }
        case connect.project.steerWithMaterials: return { queued: true, id: 'msg-1' }
        case connect.project.status: return STATUS
        default: throw new Error(`unexpected platform call ${call.alias}`)
      }
    })

    return { api: makeRemoteConnectorApi(context), calls, received }
  }

  const depsOf = (api: ConnectorApi, order: string[] = [], h: ToolHost = host()): ToolDeps => ({
    api, host: h, dir,
    session: async () => { order.push('session'); return { session: { id: 's1' } } as never },
    currentSession: () => null,
    attached: () => 'p1',
    attach: projectId => { order.push(`attach:${projectId}`) },
    log: () => undefined,
  })

  const aliases = (calls: CapturedCall[]) => calls.map(call => call.alias)

  test('modify_project_with_files: refusals first, a request batch sent and sealed, then the request naming it — named in every mode', async () => {
    const { api, calls, received } = await platform()
    const order: string[] = []
    const result = await tool('modify_project_with_files').run({ prompt: 'The cart looks broken', paths: ['cart.svg', 'film.mp4'] }, depsOf(api, order))

    expect(result.isError).not.toBe(true)
    expect(order).toEqual(['attach:p1', 'session'])
    expect(aliases(calls)).toEqual([
      connect.project.batches.open, connect.project.batches.state, connect.project.batches.file, connect.project.batches.seal,
      connect.project.requestWithMaterials, connect.project.status,
    ])
    expect(calls[0]!.body).toEqual({ kind: 'request' })
    expect(received).toEqual({ 'cart.svg': '<svg xmlns="http://www.w3.org/2000/svg"/>' })
    const request = calls.find(call => call.alias === connect.project.requestWithMaterials)!
    expect([request.path, request.body, request.timeout]).toEqual(['/connect/project/:id/request-with-materials', { prompt: 'The cart looks broken', batch: 'request-1' }, TOOL_DEADLINE_MS])
    // A triaged request may wait for the preview to wake: named and collected in the cloud mode too.
    expect(callIdOf(request)).not.toBe('')
    expect(ALWAYS_COLLECTED_ALIASES.has(connect.project.requestWithMaterials)).toBe(true)
    expect(result.text).toContain('1 accepted, 1 refused before sending')
    // The request's own limits, not a new project's.
    expect(result.text).toContain('film.mp4 — over the limits (10 files, 12 MiB each, 50 MiB in all)')
    expect(result.text).toContain('small FIX')
    expect(result.structured).toMatchObject({ project: STATUS, request: { kind: TriageKind.Fix } })
  })

  test('modify_project_with_files: nothing admissible, nothing accepted or no route — no request is made', async () => {
    const none = await platform()
    const refused = await tool('modify_project_with_files').run({ prompt: 'x', paths: ['film.mp4'] }, depsOf(none.api))
    expect([refused.isError, refused.text.startsWith('Nothing was asked'), none.calls]).toEqual([true, true, []])

    const rejected = await platform({ rejected: true })
    const unsent = await tool('modify_project_with_files').run({ prompt: 'x', paths: ['cart.svg'] }, depsOf(rejected.api))
    expect(unsent.isError).toBe(true)
    expect(aliases(rejected.calls)).not.toContain(connect.project.requestWithMaterials)

    const old = await platform({ missing: [connect.project.batches.open] })
    const unsupported = await tool('modify_project_with_files').run({ prompt: 'x', paths: ['cart.svg'] }, depsOf(old.api))
    expect([unsupported.isError, unsupported.text]).toEqual([true, `${BATCHES_UNSUPPORTED} Nothing was sent. modify_project sends the words alone.`])

    const half = await platform({ missing: [connect.project.requestWithMaterials] })
    const sentOnly = await tool('modify_project_with_files').run({ prompt: 'x', paths: ['cart.svg'] }, depsOf(half.api))
    expect(sentOnly.isError).toBe(true)
    expect(sentOnly.text).toContain('no request was made')
  })

  test('steer_agent_with_files: a steer batch sent and sealed, then the message naming it — a write named only when delegated', async () => {
    for (const llm of [ConnectLlm.Cloud, ConnectLlm.Local]) {
      const { api, calls } = await platform({ llm })
      const result = await tool('steer_agent_with_files').run({ prompt: 'Like this', paths: ['cart.svg'] }, depsOf(api, [], host({ llm })))

      expect(aliases(calls)).toEqual([
        connect.project.batches.open, connect.project.batches.state, connect.project.batches.file, connect.project.batches.seal,
        connect.project.steerWithMaterials,
      ])
      expect(calls[0]!.body).toEqual({ kind: 'steer' })
      const steer = calls.at(-1)!
      expect([steer.path, steer.body]).toEqual(['/connect/project/:id/steer-with-materials', { prompt: 'Like this', batch: 'steer-1' }])
      expect([llm, callIdOf(steer) !== '']).toEqual([llm, llm === ConnectLlm.Local])
      expect(result.text).toContain('Message msg-1 queued')
      expect(result.structured).toMatchObject({ projectId: 'p1', queued: true, files: [{ path: 'cart.svg', status: 'accepted' }] })
    }

    const old = await platform({ missing: [connect.project.batches.open] })
    const unsupported = await tool('steer_agent_with_files').run({ prompt: 'x', paths: ['cart.svg'] }, depsOf(old.api))
    expect([unsupported.isError, unsupported.text]).toEqual([true, `${BATCHES_UNSUPPORTED} Nothing was sent. steer_agent sends the message alone.`])
  })

  test('a connector without the members offers nothing it cannot do and sends nothing', async () => {
    const api = { project: { status: async () => STATUS } } as unknown as ConnectorApi
    for (const name of ['modify_project_with_files', 'steer_agent_with_files', 'attach_card_files']) {
      const result = await tool(name).run({ prompt: 'x', card: 'c1', paths: ['cart.svg'] }, depsOf(api))
      expect([name, result.isError, result.text.startsWith(BATCHES_UNSUPPORTED)]).toEqual([name, true, true])
    }
  })
})

describe('viable-sdk — modify_project reads the request\'s references where the platform can', () => {
  const fake = (opts: { withMaterials?: 'missing' | Error | 'absent', request?: 'missing' } = {}) => {
    const calls: Array<[string, unknown]> = []
    const view: ConnectRequestView = { kind: TriageKind.Question }
    const api = {
      project: {
        status: async () => STATUS,
        modify: async (id: string, prompt: string) => { calls.push(['modify', { id, prompt }]); return STATUS },
        request: async (id: string, prompt: string) => {
          calls.push(['request', { id, prompt }])
          if (opts.request === 'missing') throw new ApiStatusError(404)
          return view
        },
        ...(opts.withMaterials === 'absent' ? {} : {
          requestWithMaterials: async (id: string, body: unknown) => {
            calls.push(['requestWithMaterials', { id, body }])
            if (opts.withMaterials === 'missing') throw new ApiStatusError(404)
            if (opts.withMaterials instanceof Error) throw opts.withMaterials
            return view
          },
        }),
      },
    } as unknown as ConnectorApi

    return { api, calls }
  }

  const depsOf = (api: ConnectorApi): ToolDeps => ({
    api, host: host({ kind: ToolHostKind.Http }), session: async () => { throw new Error('none') }, currentSession: () => null,
    attached: () => 'p1', attach: () => undefined, log: () => undefined,
  })

  test('the new route first, with the prompt alone — no batch', async () => {
    const { api, calls } = fake()
    const answer = await tool('modify_project').run({ prompt: 'What does the cart do?' }, depsOf(api))

    expect(calls).toEqual([['requestWithMaterials', { id: 'p1', body: { prompt: 'What does the cart do?' } }]])
    expect(answer.text).toContain('QUESTION')
    expect(answer.structured).toMatchObject({ project: STATUS, request: { kind: TriageKind.Question } })
    expect(requestToolOf(api).withMaterials()).toBe(true)
  })

  test('a bare 404 falls back to the triaging route, then the released change — each missing route asked once', async () => {
    const triaging = fake({ withMaterials: 'missing' })
    await tool('modify_project').run({ prompt: 'one' }, depsOf(triaging.api))
    await tool('modify_project').run({ prompt: 'two' }, depsOf(triaging.api))
    expect(triaging.calls.map(([name]) => name)).toEqual(['requestWithMaterials', 'request', 'request'])

    const released = fake({ withMaterials: 'missing', request: 'missing' })
    const first = await tool('modify_project').run({ prompt: 'one' }, depsOf(released.api))
    await tool('modify_project').run({ prompt: 'two' }, depsOf(released.api))
    expect(released.calls.map(([name]) => name)).toEqual(['requestWithMaterials', 'request', 'modify', 'modify'])
    // The released change answers exactly as before.
    expect(first.structured).toEqual({ project: STATUS })

    const without = fake({ withMaterials: 'absent' })
    await tool('modify_project').run({ prompt: 'one' }, depsOf(without.api))
    expect(without.calls.map(([name]) => name)).toEqual(['request'])
  })

  test('a refusal the platform decided is thrown as it came, never retried on an older route', async () => {
    for (const refusal of [new ProjectNotFound('p1'), new ApiStatusError(404, '0b9a3f52-6a3c-4cbe-9d38-5cc2b6a8f0aa')]) {
      const { api, calls } = fake({ withMaterials: refusal })
      const answer = await tool('modify_project').run({ prompt: 'x' }, depsOf(api)).catch((e: unknown) => e)
      expect(answer).toBeDefined()
      expect(calls.map(([name]) => name)).toEqual(['requestWithMaterials'])
    }
  })
})

describe('viable-sdk — the free-flight routes with files over HTTP', () => {
  test('requestWithMaterials sends a batch only when named; steerWithMaterials the prompt and its batch', async () => {
    const context = await makeSdkContext({ apiUrl: 'http://127.0.0.1:9', token: `${CONNECT_TOKEN_PREFIX}offline_test_token` })
    const calls = captureTransport(context, () => ({}))
    const api = makeRemoteConnectorApi(context)

    await api.project.requestWithMaterials!('p1', { prompt: 'Add billing' })
    await api.project.requestWithMaterials!('p1', { prompt: 'Add billing', batch: 'r1', extra: 'x' } as never)
    await api.project.steerWithMaterials!('p1', { prompt: 'Like this', batch: 's1', extra: 'x' } as never)

    expect(calls.map(call => [call.alias, call.path, call.body, call.timeout])).toEqual([
      [connect.project.requestWithMaterials, '/connect/project/:id/request-with-materials', { prompt: 'Add billing' }, TOOL_DEADLINE_MS],
      [connect.project.requestWithMaterials, '/connect/project/:id/request-with-materials', { prompt: 'Add billing', batch: 'r1' }, TOOL_DEADLINE_MS],
      [connect.project.steerWithMaterials, '/connect/project/:id/steer-with-materials', { prompt: 'Like this', batch: 's1' }, TOOL_DEADLINE_MS],
    ])
  })
})

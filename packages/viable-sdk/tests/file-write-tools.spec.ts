import { describe, expect, test } from 'bun:test'
import { ApiStatusError } from '@owlmeans/api'
import { ResilientError } from '@owlmeans/error'
import {
  CONNECT_FILE_OPERATION_WAIT_SEC, CONNECT_TOKEN_PREFIX, connect, ConnectHarness, ConnectLlm, ConnectOutOfCredits, ConnectTarget,
  FileOperationKind, FileWriteBuild, FileWriteState, ModerationCategory,
  type ConnectFileOperation, type ConnectFileOperationQuery, type ConnectFileWritten,
} from '@owlmeans/viable-common'

import { FILE_OPERATION_HOP_MARGIN_MS } from '../src/api/consts.local.js'
import { makeRemoteConnectorApi } from '../src/api/remote.js'
import { HANDOVER_WAIT_MS, TOOL_DEADLINE_MS } from '../src/consts.js'
import { makeSdkContext } from '../src/context/index.js'
import { catalogue, catalogueHelper } from '../src/tools/catalogue.js'
import { PLATFORM_CATALOGUE, READ_ONLY, ToolHostKind } from '../src/tools/consts.js'
import { makeFileOperationsTool } from '../src/tools/file-operations.js'
import { FILE_OPERATION_ANSWER_MS, FILE_OPERATIONS_UNSUPPORTED } from '../src/tools/file-operations/consts.js'
import type { FileOperationClock } from '../src/tools/file-operations/types.js'
import { registerCatalogue } from '../src/tools/mcp.js'
import { LISTING_TOOLS } from '../src/tools/profile/listing/consts.local.js'
import type { McpServerLike, McpToolAnswer, ToolDeps, ToolHost } from '../src/tools/types.js'
import type { ConnectorApi } from '../src/types.js'
import { captureTransport } from './context.js'

/**
 * write_file and delete_file on a cloud target START the change and follow it to a verdict within
 * their answer bound; file_operation_status reads one by its id. A platform older than the start
 * routes is answered by the released save and delete, exactly as before.
 */

const PATH = 'sources/web/src/a.ts'
const OP = 'op7Kq2'
const PROTECTED = 'TargetIntegrityRefused|||target-integrity:package.json is part of the project\'s build configuration'
  + ' and cannot be edited|||'
const MODERATED = `ContentRefused|||content-refused:${ModerationCategory.BrandImpersonation}|||`

const host: ToolHost = {
  kind: ToolHostKind.Stdio, target: ConnectTarget.Cloud, llm: ConnectLlm.Cloud, harness: ConnectHarness.ClaudeCode,
  hasExecutor: false,
}

const operation = (patch: Partial<ConnectFileOperation> = {}): ConnectFileOperation => ({
  operation: OP, kind: FileOperationKind.Write, path: PATH, state: FileWriteState.Queued, updatedAt: '2026-12-22T10:00:00.000Z',
  ...patch,
})

/** A wall clock that only moves when the code under test pauses or a fake read holds. */
const fakeClock = (): { clock: FileOperationClock, advance: (ms: number) => void, elapsed: () => number } => {
  const start = 1_000_000
  let now = start

  return {
    clock: { now: () => now, pause: async ms => { now += ms } },
    advance: ms => { now += ms },
    elapsed: () => now - start,
  }
}

interface FakeFiles {
  api: ConnectorApi
  calls: string[]
  /** Every read: when it was asked (ms since the start), the wait it asked for, when it must have ended. */
  reads: Array<{ at: number, wait: number | undefined }>
}

/** A connector whose file members answer from the given functions; `null` leaves a member out. */
const fakeFiles = (members: {
  write?: ((path: string, content: string) => Promise<ConnectFileOperation>) | null
  removal?: ((path: string) => Promise<ConnectFileOperation>) | null
  operation?: ((query?: ConnectFileOperationQuery) => Promise<ConnectFileOperation>) | null
  save?: (path: string, content: string) => Promise<ConnectFileWritten>
  remove?: (path: string) => Promise<ConnectFileWritten>
}, elapsed: () => number = () => 0): FakeFiles => {
  const calls: string[] = []
  const reads: FakeFiles['reads'] = []
  const files: Record<string, unknown> = {
    save: async (projectId: string, path: string, content: string) => {
      calls.push(`save:${projectId}:${path}`)
      return await (members.save ?? (async (p: string) => ({ path: p })))(path, content)
    },
    remove: async (projectId: string, path: string) => {
      calls.push(`remove:${projectId}:${path}`)
      return await (members.remove ?? (async (p: string) => ({ path: p })))(path)
    },
  }
  if (members.write !== null) {
    files.write = async (projectId: string, path: string, content: string) => {
      calls.push(`write:${projectId}:${path}`)
      return await (members.write ?? (async () => operation()))(path, content)
    }
  }
  if (members.removal !== null) {
    files.removal = async (projectId: string, path: string) => {
      calls.push(`removal:${projectId}:${path}`)
      return await (members.removal ?? (async () => operation({ kind: FileOperationKind.Delete })))(path)
    }
  }
  if (members.operation !== null) {
    files.operation = async (projectId: string, id: string, query?: ConnectFileOperationQuery) => {
      calls.push(`operation:${projectId}:${id}`)
      reads.push({ at: elapsed(), wait: query?.wait })
      return await (members.operation ?? (async () => operation({ state: FileWriteState.Saved, written: true, build: FileWriteBuild.Built })))(query)
    }
  }

  return { api: { files } as unknown as ConnectorApi, calls, reads }
}

const depsOf = (api: ConnectorApi): ToolDeps => ({
  api, host,
  session: async () => ({ session: { id: 's1' } }) as never,
  currentSession: () => null,
  attached: () => 'p1',
  attach: () => undefined,
  detach: () => undefined,
  log: () => undefined,
}) as unknown as ToolDeps

/** The catalogue on a recording server: a tool answered exactly as the MCP boundary answers it. */
const served = (api: ConnectorApi) => {
  const callbacks = new Map<string, (args: Record<string, unknown>) => Promise<McpToolAnswer>>()
  const server: McpServerLike = { registerTool: (name, _config, cb) => { callbacks.set(name, cb) } }
  registerCatalogue(server, depsOf(api))

  return async (name: string, args: Record<string, unknown>): Promise<McpToolAnswer> => await callbacks.get(name)!(args)
}

const textOf = (answer: McpToolAnswer): string => answer.content.map(part => part.text).join('\n')

describe('viable-sdk — the file operation members over HTTP', () => {
  test('a start on its own route with the released body; a read held by wait, its deadline the hold plus the margin', async () => {
    const context = await makeSdkContext({ apiUrl: 'http://127.0.0.1:9', token: `${CONNECT_TOKEN_PREFIX}offline_test_token` })
    const calls = captureTransport(context, () => operation())
    const api = makeRemoteConnectorApi(context)

    await api.files.write!('p1', PATH, 'export const a = 1')
    await api.files.removal!('p1', PATH)
    await api.files.operation!('p1', OP, { wait: 20 })
    await api.files.operation!('p1', OP)

    expect(calls.map(call => [call.alias, call.path, call.params, call.body, call.query, call.timeout])).toEqual([
      [connect.files.write, '/connect/project/:id/files/write', { id: 'p1' }, { path: PATH, content: 'export const a = 1' }, {}, TOOL_DEADLINE_MS],
      [connect.files.removal, '/connect/project/:id/files/removal', { id: 'p1' }, { path: PATH }, {}, TOOL_DEADLINE_MS],
      [connect.files.operation, '/connect/project/:id/files/operation/:operation', { id: 'p1', operation: OP }, undefined,
        { wait: 20 }, 20_000 + FILE_OPERATION_HOP_MARGIN_MS],
      [connect.files.operation, '/connect/project/:id/files/operation/:operation', { id: 'p1', operation: OP }, undefined,
        {}, FILE_OPERATION_HOP_MARGIN_MS],
    ])
  })
})

describe('viable-sdk — write_file and delete_file follow a started change', () => {
  test('saved within the bound: the answer of the released save, text and structure alike', async () => {
    const released = fakeFiles({ write: null, removal: null, operation: null, save: async path => ({ path, buildWarning: 'Rollup failed: missing export' }) })
    const started = fakeFiles({
      operation: async () => operation({ state: FileWriteState.Saved, written: true, build: FileWriteBuild.Failed, buildWarning: 'Rollup failed: missing export' }),
    })
    const tool = catalogue.find(entry => entry.name === 'write_file')!

    const before = await tool.run({ path: PATH, content: 'x' }, depsOf(released.api))
    const after = await tool.run({ path: PATH, content: 'x' }, depsOf(started.api))

    expect(after).toEqual(before)
    expect(after.text).toBe(`Wrote ${PATH}. The preview rebuild FAILED, so the preview still serves the last version that built: Rollup failed: missing export`)
    expect(started.calls).toEqual([`write:p1:${PATH}`, `operation:p1:${OP}`])
    expect(started.reads.map(read => read.wait)).toEqual([CONNECT_FILE_OPERATION_WAIT_SEC])

    const rebuilt = fakeFiles({})
    expect(await tool.run({ path: PATH, content: 'x' }, depsOf(rebuilt.api)))
      .toEqual({ text: `Wrote ${PATH}. The preview was rebuilt.`, structured: { projectId: 'p1', path: PATH } })
  })

  test('still building at the bound: not an error — written, rebuilding, the operation and its status tool named', async () => {
    const time = fakeClock()
    const files = fakeFiles({
      operation: async query => {
        time.advance((query?.wait ?? 0) * 1000)
        return operation({ state: FileWriteState.Building, written: true })
      },
    }, time.elapsed)
    const result = await makeFileOperationsTool(files.api, { clock: time.clock }).write('p1', PATH, 'x')

    expect(result.isError).toBeUndefined()
    expect(result.text).toBe(`Wrote ${PATH}. The preview is still rebuilding — file_operation_status`
      + ` {"projectId":"p1","operation":"${OP}","wait":20} tells how it ended.`)
    expect(result.structured).toEqual({ projectId: 'p1', path: PATH, operation: OP, state: 'building', written: true })
    expect(time.elapsed()).toBeLessThanOrEqual(FILE_OPERATION_ANSWER_MS)
    expect(files.calls.filter(call => call.startsWith('save'))).toEqual([])
  })

  test('still queued at the bound: accepted, not written, and told not to write again', async () => {
    const time = fakeClock()
    const files = fakeFiles({
      operation: async query => { time.advance((query?.wait ?? 0) * 1000); return operation() },
    }, time.elapsed)
    const result = await makeFileOperationsTool(files.api, { clock: time.clock }).write('p1', PATH, 'x')

    expect(result.isError).toBeUndefined()
    expect(result.text).toStartWith(`${PATH} is accepted but not written yet`)
    expect(result.text).toContain('Do not write it again')
    expect(result.text).toContain(`"operation":"${OP}"`)
    expect(result.structured).toEqual({ projectId: 'p1', path: PATH, operation: OP, state: 'queued' })
  })

  test('the bound: every read ends inside it, whatever the platform answers, and it is under the tool deadline', async () => {
    expect(FILE_OPERATION_ANSWER_MS).toBeLessThan(HANDOVER_WAIT_MS)
    expect(FILE_OPERATION_ANSWER_MS).toBeLessThan(TOOL_DEADLINE_MS)

    // Held reads: each holds its whole wait.
    const held = fakeClock()
    const holding = fakeFiles({
      operation: async query => { held.advance((query?.wait ?? 0) * 1000); return operation({ state: FileWriteState.Writing }) },
    }, held.elapsed)
    await makeFileOperationsTool(holding.api, { clock: held.clock }).write('p1', PATH, 'x')
    for (const read of holding.reads) {
      expect(read.at + (read.wait ?? 0) * 1000 + FILE_OPERATION_HOP_MARGIN_MS).toBeLessThanOrEqual(FILE_OPERATION_ANSWER_MS)
    }
    expect(holding.reads.map(read => read.wait)).toEqual([20, 10, 0])
    expect(held.elapsed()).toBeLessThanOrEqual(FILE_OPERATION_ANSWER_MS)

    // Unheld reads (an answer at once): a rest between them, never a hot loop, and still the bound.
    const quick = fakeClock()
    const unheld = fakeFiles({ operation: async () => operation({ state: FileWriteState.Writing }) }, quick.elapsed)
    await makeFileOperationsTool(unheld.api, { clock: quick.clock }).write('p1', PATH, 'x')
    expect(unheld.reads.length).toBeLessThanOrEqual(FILE_OPERATION_ANSWER_MS / 1000)
    expect(quick.elapsed()).toBeLessThanOrEqual(FILE_OPERATION_ANSWER_MS)

    // A read the line drops at its own HTTP deadline: still inside the bound, the state known so far answered.
    const stalled = fakeClock()
    const dropping = fakeFiles({
      operation: async query => {
        stalled.advance((query?.wait ?? 0) * 1000 + FILE_OPERATION_HOP_MARGIN_MS)
        throw Object.assign(new Error('timeout of 25000ms exceeded'), { code: 'ECONNABORTED' })
      },
    }, stalled.elapsed)
    const dropped = await makeFileOperationsTool(dropping.api, { clock: stalled.clock }).write('p1', PATH, 'x')
    expect(stalled.elapsed()).toBeLessThanOrEqual(FILE_OPERATION_ANSWER_MS)
    expect(dropped.isError).toBeUndefined()
    expect(dropped.text).toContain('not written yet')
    expect(dropped.text).toContain('Its last status read failed')
    expect(dropping.calls.filter(call => call.startsWith('save'))).toEqual([])

    // A start that took most of the bound: no read that could pass it.
    const slow = fakeClock()
    const late = fakeFiles({ write: async () => { slow.advance(FILE_OPERATION_ANSWER_MS - 2_000); return operation() } }, slow.elapsed)
    const answered = await makeFileOperationsTool(late.api, { clock: slow.clock }).write('p1', PATH, 'x')
    expect(late.reads).toEqual([])
    expect(answered.structured).toEqual(expect.objectContaining({ state: 'queued', operation: OP }))
  })

  test('failed with a typed refusal: the same words and error as the released save that was refused', async () => {
    for (const marshalled of [PROTECTED, MODERATED]) {
      const released = served(fakeFiles({ write: null, removal: null, operation: null, save: async () => { throw ResilientError.ensure(marshalled) } }).api)
      const started = served(fakeFiles({ operation: async () => operation({ state: FileWriteState.Failed, written: false, error: marshalled }) }).api)

      const before = await released('write_file', { path: PATH, content: 'x' })
      const after = await started('write_file', { path: PATH, content: 'x' })
      expect([after.isError, textOf(after)]).toEqual([true, textOf(before)])
    }
    const integrity = served(fakeFiles({ operation: async () => operation({ state: FileWriteState.Failed, error: PROTECTED }) }).api)
    expect(textOf(await integrity('write_file', { path: PATH, content: 'x' }))).toContain('neither write_file nor delete_file may change it')

    // A person's refusal keeps its own class: phrased from its packed fields, never the marker.
    const url = 'https://vib-stage.owlmeans.org/?top-up=create'
    const credits = ResilientError.marshal(new ConnectOutOfCredits(ConnectOutOfCredits.encode('create', 2, 0.5, url)), { includeStack: false }).message
    const balance = served(fakeFiles({ operation: async () => operation({ state: FileWriteState.Failed, error: credits }) }).api)
    const refused = await balance('write_file', { path: PATH, content: 'x' })
    expect(refused.isError).toBe(true)
    expect(textOf(refused)).toContain(url)
    expect(textOf(refused)).not.toContain('out-of-credits:')
  })

  test('failed with no reason: a plain refusal that says the file is unchanged', async () => {
    const files = fakeFiles({ operation: async () => operation({ state: FileWriteState.Failed, written: false, error: '' }) })
    const result = await makeFileOperationsTool(files.api).write('p1', PATH, 'x')

    expect(result).toEqual({
      text: `Not written: the platform could not write ${PATH} and gave no reason — the file is unchanged. Write it again.`,
      isError: true,
    })
  })

  test('lost: the outcome said, never an error that reads as nothing written; expired after a start is lost', async () => {
    const written = await makeFileOperationsTool(fakeFiles({
      operation: async () => operation({ state: FileWriteState.Lost, written: true }),
    }).api).write('p1', PATH, 'x')
    expect(written.isError).toBeUndefined()
    expect(written.text).toStartWith(`Wrote ${PATH}, but the platform lost track of the preview rebuild`)
    expect(written.structured).toEqual({ projectId: 'p1', path: PATH, operation: OP, state: 'lost', written: true })

    const unknown = await makeFileOperationsTool(fakeFiles({
      operation: async () => operation({ state: FileWriteState.Lost, written: false }),
    }).api).write('p1', PATH, 'x')
    expect(unknown.isError).toBeUndefined()
    expect(unknown.text).toBe(`The platform lost track of this write before it finished, so whether ${PATH} was written is`
      + ' unknown: read_file shows what is stored. Write it again only if it does not hold the new content.')

    const expired = await makeFileOperationsTool(fakeFiles({
      operation: async () => ({ operation: OP, state: FileWriteState.Expired }),
    }).api).write('p1', PATH, 'x')
    expect(expired.text).toBe(unknown.text)
    expect(expired.structured).toEqual({ projectId: 'p1', path: PATH, operation: OP, state: 'expired' })
  })

  test('an older platform: the start route missing calls the released save once, and the API remembers it', async () => {
    const context = await makeSdkContext({ apiUrl: 'http://127.0.0.1:9', token: `${CONNECT_TOKEN_PREFIX}offline_test_token` })
    const calls = captureTransport(context, call => {
      // Fastify's own 404 for a route it does not have: a bare status, no incident id.
      if (call.alias === connect.files.write || call.alias === connect.files.removal) throw new ApiStatusError(404)
      return { path: PATH }
    })
    const api = makeRemoteConnectorApi(context)
    const tool = makeFileOperationsTool(api)

    expect(await tool.write('p1', PATH, 'a')).toEqual({ text: `Wrote ${PATH}. The preview was rebuilt.`, structured: { projectId: 'p1', path: PATH } })
    expect(tool.supported()).toBe(false)
    await tool.write('p1', PATH, 'b')
    expect(await tool.remove('p1', PATH)).toEqual({ text: `Deleted ${PATH}. The preview was rebuilt.`, structured: { projectId: 'p1', path: PATH } })
    expect(calls.map(call => call.alias)).toEqual([connect.files.write, connect.files.save, connect.files.save, connect.files.remove])
    expect(calls[1]!.body).toEqual({ path: PATH, content: 'a' })

    // An implementation without the members is answered by the released routes from the start.
    const older = fakeFiles({ write: null, removal: null, operation: null })
    await makeFileOperationsTool(older.api).write('p1', PATH, 'x')
    expect(older.calls).toEqual([`save:p1:${PATH}`])
  })

  test('a start that answered is never repeated on the released route; a decided 404 is thrown as it came', async () => {
    const time = fakeClock()
    const files = fakeFiles({ operation: async () => { time.advance(2_000); throw new ApiStatusError(404) } }, time.elapsed)
    const tool = makeFileOperationsTool(files.api, { clock: time.clock })
    const result = await tool.write('p1', PATH, 'x')

    expect(result.isError).toBeUndefined()
    expect(result.structured).toEqual(expect.objectContaining({ operation: OP, state: 'queued' }))
    expect(tool.supported()).toBe(true)
    expect(files.calls.filter(call => call.startsWith('save'))).toEqual([])

    const incident = fakeFiles({ write: async () => { throw new ApiStatusError(404, '0b9a3f52-6a3c-4cbe-9d38-5cc2b6a8f0aa') } })
    expect(await makeFileOperationsTool(incident.api).write('p1', PATH, 'x').catch((e: unknown) => e)).toBeInstanceOf(ApiStatusError)
    expect(incident.calls).toEqual([`write:p1:${PATH}`])
  })

  test('delete_file is the twin: started, followed, the released words — and refuses without confirm', async () => {
    const tool = catalogue.find(entry => entry.name === 'delete_file')!
    const saved = fakeFiles({ operation: async () => operation({ kind: FileOperationKind.Delete, state: FileWriteState.Saved, written: true, build: FileWriteBuild.Built }) })

    expect((await tool.run({ path: PATH }, depsOf(saved.api))).isError).toBe(true)
    expect(saved.calls).toEqual([])
    expect(await tool.run({ path: PATH, confirm: true }, depsOf(saved.api)))
      .toEqual({ text: `Deleted ${PATH}. The preview was rebuilt.`, structured: { projectId: 'p1', path: PATH } })
    expect(saved.calls).toEqual([`removal:p1:${PATH}`, `operation:p1:${OP}`])

    const time = fakeClock()
    const building = fakeFiles({
      operation: async query => {
        time.advance((query?.wait ?? 0) * 1000)
        return operation({ kind: FileOperationKind.Delete, state: FileWriteState.Building, written: true })
      },
    }, time.elapsed)
    const rebuilding = await makeFileOperationsTool(building.api, { clock: time.clock }).remove('p1', PATH)
    expect(rebuilding.isError).toBeUndefined()
    expect(rebuilding.text).toStartWith(`Deleted ${PATH}. The preview is still rebuilding — file_operation_status`)

    const refused = served(fakeFiles({ operation: async () => operation({ kind: FileOperationKind.Delete, state: FileWriteState.Failed, error: PROTECTED }) }).api)
    expect(textOf(await refused('delete_file', { path: 'package.json', confirm: true }))).toContain('neither write_file nor delete_file')

    const missing = fakeFiles({ removal: async () => { throw new ApiStatusError(404) } })
    await makeFileOperationsTool(missing.api).remove('p1', PATH)
    expect(missing.calls).toEqual([`removal:p1:${PATH}`, `remove:p1:${PATH}`])
  })
})

describe('viable-sdk — file_operation_status', () => {
  const statusOf = async (op: ConnectFileOperation, args: Record<string, unknown> = {}) => {
    const queries: Array<ConnectFileOperationQuery | undefined> = []
    const files = fakeFiles({ operation: async query => { queries.push(query); return op } })
    const result = await catalogue.find(entry => entry.name === 'file_operation_status')!
      .run({ operation: OP, ...args }, depsOf(files.api))

    return { result, queries }
  }

  test('one sentence per state, the operation as structured output — never an error for a settled one', async () => {
    const call = `file_operation_status {"projectId":"p1","operation":"${OP}","wait":20}`
    const cases: Array<[ConnectFileOperation, string]> = [
      [operation(), `The write of ${PATH} is queued: the platform has not started it yet. Read again — ${call} — and do not start it again.`],
      [operation({ state: FileWriteState.Writing }), `${PATH} is being checked and written. Read again — ${call}.`],
      [operation({ kind: FileOperationKind.Delete, state: FileWriteState.Writing }), `${PATH} is being deleted. Read again — ${call}.`],
      [operation({ state: FileWriteState.Building, written: true }),
        `Wrote ${PATH}; the preview is rebuilding. Read again — ${call} — to see how the rebuild ends.`],
      [operation({ state: FileWriteState.Saved, written: true, build: FileWriteBuild.Built }), `Wrote ${PATH}. The preview was rebuilt.`],
      [operation({ state: FileWriteState.Saved, written: true, build: FileWriteBuild.Failed, buildWarning: 'Rollup failed' }),
        `Wrote ${PATH}. The preview rebuild FAILED, so the preview still serves the last version that built: Rollup failed`],
      [operation({ kind: FileOperationKind.Delete, state: FileWriteState.Saved, written: true, build: FileWriteBuild.Built }),
        `Deleted ${PATH}. The preview was rebuilt.`],
      [operation({ state: FileWriteState.Failed, written: false, error: '' }),
        `Not written: the platform could not write ${PATH} and gave no reason — the file is unchanged.`],
      [operation({ state: FileWriteState.Lost, written: true }),
        `Wrote ${PATH}, but the platform lost track of the preview rebuild that followed, so how it ended is unknown —`
        + ' read_file shows what is stored, and project_status the preview as it stands.'],
      [{ operation: OP, state: FileWriteState.Expired }, 'No record of this operation is kept — read the file to see what is stored (read_file).'],
    ]
    for (const [op, text] of cases) {
      const { result } = await statusOf(op)
      expect([op.state, result.isError, result.text]).toEqual([op.state, undefined, text])
      expect(result.structured).toEqual({ projectId: 'p1', ...op })
    }

    const refused = await statusOf(operation({ state: FileWriteState.Failed, written: false, error: PROTECTED }))
    expect(refused.result.isError).toBeUndefined()
    expect(refused.result.text).toStartWith('Not written: package.json is part of the project\'s build configuration')
    expect(refused.result.text).toContain('neither write_file nor delete_file may change it')
  })

  test('wait crosses only when given; a platform without the route says so; the id is required', async () => {
    expect((await statusOf(operation())).queries).toEqual([undefined])
    expect((await statusOf(operation(), { wait: 20 })).queries).toEqual([{ wait: 20 }])

    const tool = catalogue.find(entry => entry.name === 'file_operation_status')!
    expect(await tool.run({ operation: OP }, depsOf(fakeFiles({ operation: null }).api)))
      .toEqual({ text: FILE_OPERATIONS_UNSUPPORTED, isError: true })
    expect(await tool.run({ operation: OP }, depsOf(fakeFiles({ operation: async () => { throw new ApiStatusError(404) } }).api)))
      .toEqual({ text: FILE_OPERATIONS_UNSUPPORTED, isError: true })
    expect((await tool.run({ operation: ' ' }, depsOf(fakeFiles({}).api))).isError).toBe(true)
  })

  test('offered with the cloud file tools only, read-only, in the files group, a read in every listing', () => {
    const tool = catalogue.find(entry => entry.name === 'file_operation_status')!
    expect(tool.annotations).toEqual(READ_ONLY)
    const names = (h: ToolHost): string[] => catalogueHelper.visibleTools(h).map(entry => entry.name)
    expect(names(host)).toContain('file_operation_status')
    expect(names({ ...host, kind: ToolHostKind.Http })).toContain('file_operation_status')
    expect(names({ ...host, target: ConnectTarget.Local, hasExecutor: true })).not.toContain('file_operation_status')
    expect(PLATFORM_CATALOGUE.capabilities.find(group => group.id === 'files')!.tools).toContain('file_operation_status')
    expect(LISTING_TOOLS.file_operation_status?.annotations).toEqual(READ_ONLY)
    for (const name of ['write_file', 'delete_file']) {
      expect(catalogue.find(entry => entry.name === name)!.description).toContain('file_operation_status')
    }
  })
})

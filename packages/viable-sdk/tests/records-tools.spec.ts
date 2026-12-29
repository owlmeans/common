import { describe, expect, test } from 'bun:test'
import { ApiStatusError } from '@owlmeans/api'
import { ResilientError } from '@owlmeans/error'
import { WorkcardKind, type Workcard } from '@owlmeans/planning'
import {
  ConnectHarness, ConnectLlm, ConnectTarget, ProjectWorkcardMissconfigured, ProjectWorkcardNotFound, RecordKind, RecordState,
  VIABLE_USER_STORY_TYPE, ViableWorkcardStatus, type ConnectCardFlow, type ConnectRecordSaved, type ConnectRecordView, type EntityRecord,
} from '@owlmeans/viable-common'

import { catalogue, catalogueHelper } from '../src/tools/catalogue.js'
import { PLATFORM_CATALOGUE, ToolHostKind } from '../src/tools/consts.js'
import { recordsToolHelper } from '../src/tools/records.js'
import { CARD_FLOW_UNSUPPORTED, RECORD_UNNAMED, RECORDS_UNSUPPORTED } from '../src/tools/records/consts.js'
import { refusalHelper } from '../src/tools/refusal.js'
import type { ToolDeps, ToolHost } from '../src/tools/types.js'
import type { ConnectorApi } from '../src/types.js'

/** What the project knows about itself through a connector: read, written whole against what was read, removed. */
const RECORD_TOOLS = ['list_records', 'get_record', 'save_record', 'delete_record']

const host = (patch: Partial<ToolHost> = {}): ToolHost => ({
  kind: ToolHostKind.Stdio, target: ConnectTarget.Cloud, llm: ConnectLlm.Cloud, harness: ConnectHarness.ClaudeCode, hasExecutor: true, ...patch,
})

const tool = (name: string) => catalogue.find(entry => entry.name === name)!

const loan = (over: Partial<EntityRecord> = {}): EntityRecord => ({
  version: 1, key: 'loan', origin: { by: 'person' }, state: RecordState.Agreed, name: 'Loan', description: 'A thing lent.', kind: 'record',
  attributes: [], relations: [], ...over,
}) as EntityRecord

const viewOf = (over: Partial<ConnectRecordView> = {}): ConnectRecordView => ({
  kind: RecordKind.Entity, key: 'loan', seq: 7, revision: 2, record: loan(), cards: ['US-1'], ...over,
})

const makeApi = (opts: { saved?: ConnectRecordSaved, refuse?: Error, older?: boolean, without?: boolean, flow?: ConnectCardFlow } = {}) => {
  const calls: Array<[string, ...unknown[]]> = []
  const said = <T>(name: string, answer: T) => async (...args: unknown[]): Promise<T> => {
    calls.push([name, ...args])
    if (opts.older === true) throw new ApiStatusError(404)
    if (opts.refuse != null) throw opts.refuse
    return answer
  }
  const story = {
    id: 'c1', code: 'US-1', type: VIABLE_USER_STORY_TYPE, kind: WorkcardKind.Card, parent: 'p1', parents: ['p1'], title: 'Lend',
    status: ViableWorkcardStatus.InProgress,
  } as unknown as Workcard
  const api = {
    cards: { ...(opts.without === true ? {} : { flow: said('flow', opts.flow) }) },
    ...(opts.without === true ? {} : {
      records: {
        list: said('list', { items: [
          { kind: RecordKind.Screen, key: 'loans', title: 'Loans', state: 'built', hint: 'main/user' },
          { kind: RecordKind.Entity, key: 'loan', title: 'Loan', state: 'agreed', hint: 'due' },
        ] }),
        get: said('get', viewOf()),
        save: said('save', opts.saved ?? { saved: true, record: viewOf({ seq: 8 }) }),
        remove: said('remove', { removed: true }),
      },
    }),
    planning: { cards: { load: async (id: string) => id === 'c1' ? story : null, list: async () => ({ items: [story], total: 1, page: 0 }) } },
  } as unknown as ConnectorApi

  return { api, calls }
}

const depsOf = (api: ConnectorApi): ToolDeps => ({
  api, host: host(), session: async () => ({ session: { id: 's1' } }) as never, currentSession: () => null,
  attached: () => 'p1', attach: () => undefined, log: () => undefined,
}) as unknown as ToolDeps

describe('viable-sdk — the records tools', () => {
  test('one capability group, on every host, the reads marked as reads', () => {
    expect(PLATFORM_CATALOGUE.capabilities.find(entry => entry.id === 'records')!.tools).toEqual(RECORD_TOOLS)
    for (const where of [host(), host({ kind: ToolHostKind.Http, hasExecutor: false }), host({ target: ConnectTarget.Local })]) {
      const names = catalogueHelper.visibleTools(where).map(entry => entry.name)
      expect(RECORD_TOOLS.filter(name => !names.includes(name))).toEqual([])
    }
    expect(RECORD_TOOLS.map(name => tool(name).annotations.readOnlyHint)).toEqual([true, true, false, false])
  })

  test('the list is told by kind, one record with the number a change of it names', async () => {
    const { api, calls } = makeApi()
    const list = await tool('list_records').run({}, depsOf(api))
    expect(list.text).toBe('entity (1):\n  loan · Loan · agreed — due\nscreen (1):\n  loans · Loans · built — main/user')
    const one = await tool('get_record').run({ kind: RecordKind.Entity, key: 'loan' }, depsOf(api))
    expect(one.text).toContain('seq 7 (save_record names it) · revision 2 · used by US-1')
    expect(calls).toEqual([['list', 'p1', undefined], ['get', 'p1', RecordKind.Entity, 'loan']])
  })

  test('a change names what was read; a new record gets its key from its name and the lists its kind holds', async () => {
    const { api, calls } = makeApi()
    await tool('save_record').run({ kind: RecordKind.Entity, key: 'loan', seq: 7, record: { name: 'Loan', attributes: [], relations: [] } }, depsOf(api))
    await tool('save_record').run({ kind: RecordKind.Test, record: { title: 'Lends once', level: 'e2e', scenario: 'Lend twice.' } }, depsOf(api))

    expect(calls[0]).toEqual(['save', 'p1', RecordKind.Entity, 'loan', {
      record: { name: 'Loan', attributes: [], relations: [], kind: 'record', description: '' }, expect: 7,
    }])
    expect(calls[1]).toEqual(['save', 'p1', RecordKind.Test, 'lends-once', {
      record: { title: 'Lends once', level: 'e2e', scenario: 'Lend twice.', criteria: [], covers: {} }, expect: null,
    }])
    // Nothing to spell a key from: said before anything is sent.
    expect(await tool('save_record').run({ kind: RecordKind.Entity, record: { name: 'Займ' } }, depsOf(api))).toEqual({ text: RECORD_UNNAMED, isError: true })
    expect(calls).toHaveLength(2)
  })

  test('a record somebody else changed is not written over: the answer holds it as it stands', async () => {
    const { api } = makeApi({ saved: { saved: false, record: viewOf({ seq: 9 }) } })
    const answer = await tool('save_record').run({ kind: RecordKind.Entity, key: 'loan', seq: 7, record: { name: 'Loan' } }, depsOf(api))
    expect(answer.isError).toBe(true)
    expect(answer.text).toContain('somebody else changed the record since you read it')
    expect(answer.text).toContain('seq 9')

    const gone = makeApi({ saved: { saved: false, record: null } })
    expect((await tool('save_record').run({ kind: RecordKind.Entity, key: 'loan', seq: 7, record: { name: 'Loan' } }, depsOf(gone.api))).text)
      .toContain('there is no entity "loan" any more')
  })

  test('a platform or a connector older than the records says so', async () => {
    for (const { api } of [makeApi({ older: true }), makeApi({ without: true })]) {
      const args = { kind: RecordKind.Entity, key: 'loan', record: { name: 'Loan' } }
      for (const name of RECORD_TOOLS) expect(await tool(name).run(args, depsOf(api))).toEqual({ text: RECORDS_UNSUPPORTED, isError: true })
      expect(await tool('card_flow').run({ cardId: 'c1' }, depsOf(api))).toEqual({ text: CARD_FLOW_UNSUPPORTED, isError: true })
    }
  })

  test('a record that is not there, one in use and a shape no kind has are told as records, never as stories', async () => {
    const absent = makeApi({ refuse: new ProjectWorkcardNotFound('loan') })
    expect((await tool('get_record').run({ kind: RecordKind.Entity, key: 'loan' }, depsOf(absent.api))).text).toContain('no entity "loan"')
    const told = [
      new ProjectWorkcardMissconfigured('record-in-use:loan'), new ProjectWorkcardMissconfigured('record-key:Loan'),
      new ResilientError('FieldsInvalid', 'planning:fields-invalid:body:entity:must have required property attributes'),
    ].map(error => refusalHelper.refusalPhrase(error))
    expect(told[0]).toContain('a card that is not finished uses it')
    expect(told[1]).toContain('list_records shows the keys in use')
    expect(told[2]).toContain('save_record says what each kind')
    expect(told.some(text => /story/.test(text))).toBe(false)
  })
})

describe('viable-sdk — card_flow', () => {
  test('each run with what it has done, where it is and what is ahead', async () => {
    const flow: ConnectCardFlow = {
      card: 'c1',
      runs: [
        { runId: 'story:c1', flow: 'vib:story:develop', status: 'running', completed: ['prepare', 'common'], current: 'sides', pending: ['sides', 'integrate'], startedAt: '2026-12-28T07:00:00.000Z', updatedAt: '2026-12-28T07:10:00.000Z' },
        { runId: 'story:c1/1.sides.1', parent: 'story:c1', flow: 'vib:dev:web', app: 'main', status: 'waiting', question: 'q1', completed: [], pending: [], startedAt: '2026-12-28T07:05:00.000Z', updatedAt: '2026-12-28T07:10:00.000Z' },
      ],
    }
    const { api } = makeApi({ flow })
    const { text } = await tool('card_flow').run({ cardId: 'US-1' }, depsOf(api))
    expect(text.split('\n')).toEqual([
      'Runs of US-1, oldest first:',
      'vib:story:develop · running · started 2026-12-28T07:00:00.000Z',
      '    done: prepare, common',
      '    at: sides',
      '    ahead: integrate',
      '  part vib:dev:web (main) · waiting · started 2026-12-28T07:05:00.000Z',
      '    waits for an answer: next_question reads it',
    ])
    expect(recordsToolHelper.renderFlow('US-2', { card: 'c2', runs: [] })).toBe('US-2 has not been run yet.')
  })
})

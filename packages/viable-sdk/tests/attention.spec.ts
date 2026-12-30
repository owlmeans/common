import { describe, expect, test } from 'bun:test'
import { IntrinsicStatus, WorkcardKind, type Workcard, type WorkcardQuery } from '@owlmeans/planning'
import {
  ConnectHarness, ConnectLlm, ConnectTarget, VIABLE_SPEC_CARD_TYPE, VIABLE_TASK_TYPE, VIABLE_USER_STORY_TYPE, ViableWorkcardStatus,
  viableWorkHelper,
} from '@owlmeans/viable-common'
import { z } from 'zod'

import { makeProjectAttention } from '../src/tools/attention.js'
import { ATTENTION_CARDS_MAX, ATTENTION_QUIET_MS, ATTENTION_READ_STATUSES, ATTENTION_STATUSES } from '../src/tools/attention/consts.js'
import { createAttentionMemory } from '../src/tools/attention/memory.js'
import { ToolHostKind } from '../src/tools/consts.js'
import { registerCatalogue } from '../src/tools/mcp.js'
import { claudeListingProfile, localPluginProfile } from '../src/tools/profile/listing.js'
import type { ConnectorApi } from '../src/types.js'
import type { McpToolAnswer, ToolDeps, ToolHost } from '../src/tools/types.js'

/**
 * The first answer about a project, given while no card of it is being worked on, names the cards that wait for a person:
 * open gaps, a failed development, a failed design. Once a conversation; never in place of the tool's own answer.
 */
const card = (id: string, status: string, patch: Partial<Workcard> = {}): Workcard => ({
  id, kind: WorkcardKind.Card, type: VIABLE_USER_STORY_TYPE, code: id.toUpperCase(), parent: 'p1', parents: ['p1'],
  title: `Title of ${id}`, status, intrinsic: IntrinsicStatus.Planned, fields: {}, ...patch,
} as unknown as Workcard)

const seat = (cards: Workcard[], opts: { host?: Partial<ToolHost>, fail?: boolean, hang?: boolean, attached?: string } = {}) => {
  const board = [...cards]
  const queries: WorkcardQuery[] = []
  const logged: string[] = []
  const api = {
    project: { status: async () => ({ project: { id: 'p1', name: 'Pots', alias: 'pots', status: 'confirmed' }, agent: { locked: false } }) },
    planning: {
      cards: {
        load: async (id: string) => board.find(entry => entry.id === id) ?? null,
        list: async (query: WorkcardQuery) => {
          queries.push(query)
          if (opts.fail === true && Array.isArray(query.status)) throw new Error('store away')
          if (opts.hang === true && Array.isArray(query.status)) return await new Promise(() => undefined)
          const statuses = query.status == null ? null : [query.status].flat()
          const codes = query.code == null ? null : [query.code].flat()
          const items = board.filter(entry => (statuses == null || statuses.includes(entry.status ?? ''))
            && (codes == null || codes.includes(entry.code ?? '')))

          return { items, total: items.length, page: 0 }
        },
      },
    },
  } as unknown as ConnectorApi
  const deps: ToolDeps = {
    api,
    host: {
      kind: ToolHostKind.Stdio, target: ConnectTarget.Cloud, llm: ConnectLlm.Cloud, harness: ConnectHarness.ClaudeCode,
      hasExecutor: false, ...opts.host,
    },
    session: async () => { throw new Error('no session') },
    currentSession: () => null,
    attached: () => opts.attached ?? null,
    attach: () => undefined,
    log: line => { logged.push(line) },
  }

  return { deps, board, queries, logged }
}

/** The catalogue as a server registers it: each tool's declared output and its handler. */
const serve = (deps: ToolDeps) => {
  const tools = new Map<string, { output?: z.ZodRawShape, run: (args: Record<string, unknown>) => Promise<McpToolAnswer> }>()
  registerCatalogue({
    registerTool: (name: string, spec: { outputSchema?: z.ZodRawShape }, run: never) => { tools.set(name, { output: spec.outputSchema, run }) },
  } as never, deps)

  return {
    output: (name: string) => tools.get(name)!.output,
    call: async (name: string, args: Record<string, unknown> = { projectId: 'p1' }) => await tools.get(name)!.run(args),
  }
}

const noteOf = (answer: McpToolAnswer): string | undefined => answer.content.map(part => part.text).find(text => text.startsWith('ATTENTION'))

const GAPS = card('spec-1', ViableWorkcardStatus.Gaps, {
  type: VIABLE_SPEC_CARD_TYPE, fields: { tally: { criteria: 12, passing: 9, gaps: 3 } } as never,
})
const FAILED = card('task-2', ViableWorkcardStatus.Failed, { type: VIABLE_TASK_TYPE, fields: { warning: 'The build stopped' } as never })

describe('the cards that wait for a person', () => {
  test('the first answer about the project tells them, after the answer of the tool itself', async () => {
    const { deps } = seat([FAILED, card('us-3', ViableWorkcardStatus.DesignFailed), GAPS, card('us-4', ViableWorkcardStatus.Planned)])
    const answer = await serve(deps).call('list_cards')

    expect(answer.isError).toBeUndefined()
    expect(answer.content).toHaveLength(2)
    expect(answer.content[0]!.text).toContain('US-4')
    const note = noteOf(answer)!
    expect(note).toContain('SPEC-1 · spec · open gaps — Title of spec-1\n      open gaps: 3 · criteria met: 9 of 12')
    expect(note).toContain('TASK-2 · task · failed — Title of task-2\n      The build stopped')
    expect(note).toContain('US-3 · user story · design failed')
    expect(note).not.toContain('US-4')
    // The board's own order: gaps, a failed development, a failed design.
    expect([note.indexOf('SPEC-1'), note.indexOf('TASK-2'), note.indexOf('US-3')].every((at, index, all) => index === 0 || at > all[index - 1]!)).toBe(true)
    expect(note).toContain('only when the user agrees')
    expect((answer.structuredContent as { attention?: string }).attention).toBe(note)
  })

  test('once a conversation, whatever tool comes next — and again after the project was quiet', async () => {
    let now = 1_000_000
    const { deps } = seat([GAPS])
    const server = serve({ ...deps, attention: createAttentionMemory(() => now) })

    expect(noteOf(await server.call('project_status'))).toBeDefined()
    expect(noteOf(await server.call('list_cards'))).toBeUndefined()
    // Each call keeps the conversation going, so its length does not matter.
    now += ATTENTION_QUIET_MS - 1
    expect(noteOf(await server.call('list_cards'))).toBeUndefined()
    now += ATTENTION_QUIET_MS - 1
    expect(noteOf(await server.call('list_cards'))).toBeUndefined()
    now += ATTENTION_QUIET_MS
    expect(noteOf(await server.call('list_cards'))).toBeDefined()
  })

  test('nothing while a run works on any card; told by the first answer after it ended', async () => {
    for (const status of Object.values(ViableWorkcardStatus).filter(value => viableWorkHelper.isRunning(value))) {
      const { deps, board } = seat([GAPS, card('us-9', status)])
      const server = serve(deps)
      expect(noteOf(await server.call('list_cards'))).toBeUndefined()
      board.pop()
      expect(noteOf(await server.call('list_cards'))).toContain('SPEC-1')
    }
  })

  test('a project with nothing open says nothing, and a card that fails later is told in the same conversation', async () => {
    const { deps, board } = seat([card('us-1', ViableWorkcardStatus.Completed), card('us-2', ViableWorkcardStatus.Developed)])
    const server = serve(deps)
    expect(noteOf(await server.call('list_cards'))).toBeUndefined()
    board.push(FAILED)
    expect(noteOf(await server.call('list_cards'))).toContain('TASK-2')
  })

  test('a member is told under its container only; a failed member of a healthy container by itself', async () => {
    const member = card('us-5', ViableWorkcardStatus.Gaps, { parents: ['p1', 'spec-1'] })
    expect(noteOf(await serve(seat([GAPS, member]).deps).call('list_cards'))).not.toContain('US-5')
    expect(noteOf(await serve(seat([member]).deps).call('list_cards'))).toContain('US-5')
  })

  test('many cards: the first ones named, the rest counted', async () => {
    const cards = Array.from({ length: ATTENTION_CARDS_MAX + 4 }, (_, at) => card(`us-${at + 100}`, ViableWorkcardStatus.Failed))
    expect(noteOf(await serve(seat(cards).deps).call('list_cards'))).toContain('and 4 more — list_cards shows them')
  })

  test('the attached project counts; a tool about no project, and a refusal, tell nothing', async () => {
    const attached = seat([GAPS], { attached: 'p1' })
    const server = serve(attached.deps)
    expect(noteOf(await server.call('describe_platform', {}))).toBeUndefined()
    const refused = await server.call('card_design', { cardId: 'US-404' })
    expect(refused.isError).toBe(true)
    expect(noteOf(refused)).toBeUndefined()
    expect(noteOf(await server.call('list_cards', {}))).toContain('SPEC-1')
  })

  test('a store that does not answer, or answers too late, costs the note and never the answer', async () => {
    const failing = seat([GAPS], { fail: true })
    const answer = await serve(failing.deps).call('list_cards')
    expect(answer.isError).toBeUndefined()
    expect(answer.content).toHaveLength(1)
    expect(failing.logged.join('\n')).toContain('store away')

    const late = await serve(seat([GAPS], { hang: true }).deps).call('list_cards')
    expect(late.isError).toBeUndefined()
    expect(late.content).toHaveLength(1)
  }, 10_000)

  test('of two answers given at once, one tells', async () => {
    const server = serve(seat([GAPS]).deps)
    const answers = await Promise.all([server.call('list_cards'), server.call('list_cards'), server.call('project_status')])
    expect(answers.filter(answer => noteOf(answer) != null)).toHaveLength(1)
  })

  test('reads the cards in trouble and the ones at work, of this project, in one read', async () => {
    const { deps, queries } = seat([GAPS])
    await makeProjectAttention(deps).added({ projectId: 'p1' }, { text: 'said' })
    expect(queries).toHaveLength(1)
    expect(queries[0]).toMatchObject({ kind: WorkcardKind.Card, parent: 'p1', status: [...ATTENTION_READ_STATUSES] })
    expect(ATTENTION_STATUSES.every(status => viableWorkHelper.isFailed(status))).toBe(true)
    expect(Object.values(ViableWorkcardStatus).filter(status => viableWorkHelper.isFailed(status)).sort()).toEqual([...ATTENTION_STATUSES].sort())
  })
})

describe('the note where the answer has a declared shape', () => {
  test('a local plugin declares it and answers it in both parts, in a shape its own schema accepts', async () => {
    const server = serve(seat([GAPS], { host: { profile: localPluginProfile, target: ConnectTarget.Local, hasExecutor: true } }).deps)
    const output = server.output('list_cards')!
    expect(output.attention).toBeDefined()
    const answer = await server.call('list_cards')
    expect(noteOf(answer)).toContain('SPEC-1')
    expect(z.object(output).strict().safeParse(answer.structuredContent).success).toBe(true)
    expect((answer.structuredContent as { attention?: string }).attention).toContain('SPEC-1')
  })

  test('a hosted listing keeps its declared shape: the note is a text of the answer alone', async () => {
    const hosted = { kind: ToolHostKind.Http, profile: claudeListingProfile }
    const server = serve(seat([GAPS], { host: hosted }).deps)
    const output = server.output('list_cards')!
    expect(output.attention).toBeUndefined()
    const answer = await server.call('list_cards')
    expect(noteOf(answer)).toContain('SPEC-1')
    expect(answer.structuredContent).toBeDefined()
    expect(answer.structuredContent).not.toHaveProperty('attention')
    expect(z.object(output).strict().safeParse(answer.structuredContent).success).toBe(true)
  })
})

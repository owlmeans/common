import { describe, expect, test } from 'bun:test'
import { tool } from '@langchain/core/tools'
import * as z from 'zod'
import { ExecutionLevel } from '@owlmeans/llm-common'
import type { Execution, LlmModel, PromptService } from '@owlmeans/llm'
import { makePromptService } from '@owlmeans/llm'
import type { AgentPlugin, AgentToolSet } from '../src/index.js'
import {
  createMemoryConversationStore, createMemoryEventStore, createMemoryGraphStore, makeAgentModel, memoryEventsPlugin,
  memoryGraphPlugin, summarizePlugin, toolHelper,
} from '../src/index.js'
import { scriptedModel } from './_tools/model.js'

/**
 * A read-only run (`AgentOptions.readOnly`) changes nothing: the allowlist applies to the MERGED tool set — the
 * caller's tools and every plugin's — a plugin tool is taken to write unless its plugin declares it read-only, and
 * no finish hook runs unless its plugin declares it records nothing. A run without `readOnly` is untouched.
 */
let seq = 0
const execution = (): Execution => ({
  level: ExecutionLevel.Helper,
  purpose: { dedication: 'project:p1' },
  policy: { effort: 'standard' as never },
  prompt: { role: 'You are a test agent.' },
  models: (() => { throw new Error('unused') }) as never,
  prompts: () => makePromptService({}, `read-only-spec-${++seq}`) as PromptService,
} as unknown as Execution)

const answering = (answer: unknown): LlmModel =>
  ({ invoke: async () => answer, ask: async () => answer as string } as unknown as LlmModel)

const named = (name: string, written: string[] = []) => tool(async () => {
  written.push(name)
  return `${name} ran`
}, { name, description: `The ${name} test tool.`, schema: z.object({}) })

/** The caller's own tools: two that read, one that writes. */
const own = (): AgentToolSet => ({
  read_file: named('read_file'), list_files: named('list_files'), write_file: named('write_file'),
} as unknown as AgentToolSet)

/** A plugin like the materials one: three tools that read (declared), one that writes into the tree, a finish hook. */
const materialsLike = (finished: string[], declare = true): AgentPlugin => ({
  alias: 'materials-like',
  tools: () => ({
    list_materials: named('list_materials'), read_material: named('read_material'),
    view_material: named('view_material'), place_material: named('place_material'),
  } as unknown as AgentToolSet),
  ...(declare ? { readOnly: { tools: ['list_materials', 'read_material', 'view_material'] } } : {}),
  onFinish: async () => { finished.push('materials-like') },
})

const READS = ['read_file', 'list_files']

describe('agent — a read-only run', () => {
  test('never offers a plugin\'s writing tool; a declared read-only plugin tool stays', async () => {
    const finished: string[] = []
    const scripted = scriptedModel([{ content: 'answered' }])
    const agent = makeAgentModel({
      exec: execution(), agentModel: scripted.model, tools: own(), plugins: [materialsLike(finished)],
      readOnly: { tools: READS },
    })

    await agent.invoke('what does the header say?')

    expect(scripted.bound()[0]).toEqual(['read_file', 'list_files', 'list_materials', 'read_material', 'view_material'])
  })

  test('a plugin that declares nothing offers no tool at all — a plugin is taken to write', async () => {
    const scripted = scriptedModel([{ content: 'answered' }])
    await makeAgentModel({
      exec: execution(), agentModel: scripted.model, tools: own(), plugins: [materialsLike([], false)],
      readOnly: { tools: READS },
    }).invoke('a question')

    expect(scripted.bound()[0]).toEqual(READS)
  })

  test('the caller\'s allowlist names a plugin tool too — it applies to the merged set', async () => {
    const scripted = scriptedModel([{ content: 'answered' }])
    await makeAgentModel({
      exec: execution(), agentModel: scripted.model, tools: own(), plugins: [materialsLike([], false)],
      readOnly: { tools: [...READS, 'list_materials'] },
    }).invoke('a question')

    expect(scripted.bound()[0]).toEqual([...READS, 'list_materials'])
  })

  test('a writing tool the model calls anyway is not found and never runs', async () => {
    const written: string[] = []
    const scripted = scriptedModel([{ toolCalls: [{ name: 'place_material', args: {} }] }, { content: 'done' }])
    const plugin: AgentPlugin = {
      alias: 'writer', tools: () => ({ place_material: named('place_material', written) } as unknown as AgentToolSet),
    }
    const result = await makeAgentModel({
      exec: execution(), agentModel: scripted.model, tools: own(), plugins: [plugin], readOnly: { tools: READS },
    }).invoke('a question')

    expect(written).toEqual([])
    expect(JSON.stringify(result.messages)).toContain('Tool place_material not found')
  })

  test('skips every finish hook its plugin does not declare read-only — the summary is never written', async () => {
    const store = createMemoryConversationStore()
    const finished: string[] = []
    const declared: AgentPlugin = { alias: 'declared', readOnly: { finish: true }, onFinish: async () => { finished.push('declared') } }
    const agent = makeAgentModel({
      exec: execution(), agentModel: scriptedModel([{ content: 'answered' }]).model, tools: own(), autoFinish: false,
      plugins: [summarizePlugin({ store, model: () => answering({ summary: 's', advice: 'a' }) }), materialsLike(finished), declared],
      readOnly: { tools: READS },
    })

    const result = await agent.invoke('a question')
    await result.run.finish({ status: 'ok' as never })

    expect(finished).toEqual(['declared'])
    expect(await store.last({ conversationId: 'project:p1', scope: 'p1' }, 5)).toEqual([])
  })

  test('keeps the memory plugins\' reads, never their writes', async () => {
    const scripted = scriptedModel([{ content: 'answered' }])
    await makeAgentModel({
      exec: execution(), agentModel: scripted.model, tools: {},
      plugins: [
        memoryGraphPlugin({ store: createMemoryGraphStore(), injectIndex: false }),
        memoryEventsPlugin({ store: createMemoryEventStore(), window: 0 }),
      ],
      readOnly: {},
    }).invoke('a question')

    expect(scripted.bound()[0]).toEqual(['memory_index', 'memory_read', 'event_read'])
  })
})

describe('agent — a run that is not read-only is untouched', () => {
  test('every tool of every contribution is offered, in the order merged', async () => {
    const scripted = scriptedModel([{ content: 'done' }])
    await makeAgentModel({
      exec: execution(), agentModel: scripted.model, tools: own(), plugins: [materialsLike([])],
    }).invoke('place the logo')

    expect(scripted.bound()[0]).toEqual([
      'read_file', 'list_files', 'write_file', 'list_materials', 'read_material', 'view_material', 'place_material',
    ])
  })

  test('every finish hook runs, the summary written', async () => {
    const store = createMemoryConversationStore()
    const finished: string[] = []
    await makeAgentModel({
      exec: execution(), agentModel: scriptedModel([{ content: 'done' }]).model, tools: own(),
      plugins: [summarizePlugin({ store, model: () => answering({ summary: 's', advice: 'a' }) }), materialsLike(finished)],
    }).invoke('place the logo')

    expect(finished).toEqual(['materials-like'])
    expect((await store.last({ conversationId: 'project:p1', scope: 'p1' }, 5)).map(event => event.summary)).toEqual(['s'])
  })
})

describe('agent — toolHelper.pick', () => {
  test('keeps the tools whose own name is listed, under their keys', () => {
    const picked = toolHelper.pick({ local: named('read_file'), other: named('write_file') } as unknown as AgentToolSet, ['read_file'])

    expect(Object.keys(picked)).toEqual(['local'])
  })
})

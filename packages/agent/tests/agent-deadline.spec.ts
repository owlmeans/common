import { describe, expect, test } from 'bun:test'
import { tool } from '@langchain/core/tools'
import type { BaseChatModel } from '@langchain/core/language_models/chat_models'
import { AIMessage, AIMessageChunk, ToolMessage } from '@langchain/core/messages'
import * as z from 'zod'
import { ExecutionLevel } from '@owlmeans/llm-common'
import type { Execution } from '@owlmeans/llm'
import { AgentRunStatus } from '@owlmeans/agent-common'
import { AGENT_EXPIRED_NOTE, AGENT_EXPIRED_TOOL_RESULT, makeAgentModel } from '../src/index.js'
import type { AgentPlugin, AgentRunOutcome, AgentToolSet } from '../src/index.js'
import { scriptedModel } from './_tools/model.js'

const execution = (): Execution => ({
  level: ExecutionLevel.Helper,
  purpose: { dedication: 'project:p1' },
  policy: { effort: 'standard' as never },
  prompt: { role: 'You are a test agent.' },
  models: (() => { throw new Error('unused') }) as never,
} as unknown as Execution)

const sleep = async (ms: number): Promise<void> => await new Promise(resolve => setTimeout(resolve, ms))

/** A model whose every answer takes `delayMs` — and that would stop answering if its call's signal aborted, as a provider client does. */
const slowModel = (delayMs: number) => {
  let asked = 0
  const signals: Array<AbortSignal | undefined> = []
  const stream = async (_messages: unknown, options: { signal?: AbortSignal } = {}) => {
    asked += 1
    signals.push(options.signal)
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(resolve, delayMs)
      options.signal?.addEventListener('abort', () => {
        clearTimeout(timer)
        reject(Object.assign(new Error('This operation was aborted'), { name: 'AbortError' }))
      })
    })

    return (async function* () { yield new AIMessageChunk({ content: 'late answer' }) })()
  }
  const model = { bindTools: () => ({ ...model, stream }), stream }

  return { model: model as unknown as BaseChatModel, asked: () => asked, signals: () => signals }
}

/** Records the outcome every run is finalized with. */
const outcomes = (): { plugin: AgentPlugin, seen: AgentRunOutcome[] } => {
  const seen: AgentRunOutcome[] = []
  return { seen, plugin: { alias: 'outcomes', onFinish: async (_run, _result, outcome) => { seen.push(outcome) } } }
}

const slowTool = (ms: number) => tool(
  async () => {
    await sleep(ms)
    return 'tool done'
  },
  { name: 'slow', description: 'Takes a while.', schema: z.object({}) },
) as unknown as AgentToolSet[string]

describe('agent — the run deadline (deadlineAt)', () => {
  test('a model call still answering at the deadline is never cut: it answers in full, is spectated, and the run ends expired', async () => {
    const slow = slowModel(150)
    const { plugin, seen } = outcomes()
    const billed: string[] = []
    const agent = makeAgentModel({
      exec: execution(), agentModel: slow.model, tools: {}, plugins: [plugin], deadlineAt: Date.now() + 40,
      spectate: async (_input, message) => { billed.push(String(message.content)) },
    })

    const startedAt = Date.now()
    const result = await agent.invoke('take your time')

    expect(Date.now() - startedAt).toBeGreaterThanOrEqual(140)
    expect(result.expired).toBe(true)
    expect(result.stopped).toBeUndefined()
    expect(slow.asked()).toBe(1)
    // No signal reaches the model: the provider charges a call whatever cuts it, so none is cut.
    expect(slow.signals()[0]).toBeUndefined()
    // The call that started before the deadline is billed and kept.
    expect(billed).toEqual(['late answer'])
    expect(result.messages).toHaveLength(2)
    expect(result.message.content).toBe('late answer')
    expect(seen).toEqual([{ status: AgentRunStatus.Ok, note: AGENT_EXPIRED_NOTE }])
  })

  test('an answer that arrives after the deadline is billed, and none of its tool calls runs', async () => {
    let ran = 0
    const counted = tool(
      async () => {
        ran += 1
        return 'tool done'
      },
      { name: 'slow', description: 'Counts its runs.', schema: z.object({}) },
    ) as unknown as AgentToolSet[string]
    const scripted = scriptedModel([
      { toolCalls: [{ name: 'slow', args: {} }], before: async () => await sleep(120) },
      { content: 'never asked' },
    ])
    const billed: number[] = []
    const agent = makeAgentModel({
      exec: execution(), agentModel: scripted.model, tools: { slow: counted }, deadlineAt: Date.now() + 40,
      spectate: async (_input, _message, _action, turn) => { billed.push(turn) },
    })

    const result = await agent.invoke('use the slow tool')

    expect(scripted.turns()).toBe(1)
    expect(billed).toEqual([0])
    expect(ran).toBe(0)
    expect(result.expired).toBe(true)
    expect(result.message.tool_calls?.[0]?.name).toBe('slow')
    const last = result.messages.at(-1)
    expect(last).toBeInstanceOf(ToolMessage)
    expect((last as ToolMessage).content).toBe(AGENT_EXPIRED_TOOL_RESULT)
    expect((last as ToolMessage).tool_call_id).toBe(result.message.tool_calls?.[0]?.id)
  })

  test('a call that fails past the deadline goes to no fallback: the run ends expired', async () => {
    const failing = scriptedModel([{ error: 'provider down', before: async () => await sleep(80) }])
    const fallback = scriptedModel([{ content: 'never asked' }])
    const agent = makeAgentModel({
      exec: execution(), agentModel: failing.model, fallbacks: [fallback.model], tools: {}, deadlineAt: Date.now() + 30,
    })

    const result = await agent.invoke('anything')

    expect(failing.turns()).toBe(1)
    expect(fallback.turns()).toBe(0)
    expect(result.expired).toBe(true)
  })

  test('no model call starts after the deadline: a tool that outlives it finishes, and the run ends there', async () => {
    const scripted = scriptedModel([
      { toolCalls: [{ name: 'slow', args: {} }] },
      { content: 'never asked' },
    ])
    const agent = makeAgentModel({
      exec: execution(), agentModel: scripted.model, tools: { slow: slowTool(120) }, deadlineAt: Date.now() + 40,
    })

    const result = await agent.invoke('use the slow tool')

    expect(scripted.turns()).toBe(1)
    expect(result.expired).toBe(true)
    const last = result.messages.at(-1)
    expect(last).toBeInstanceOf(ToolMessage)
    expect((last as ToolMessage).content).toBe('tool done')
    // The last answer that arrived is the run's message.
    expect(result.message).toBeInstanceOf(AIMessage)
    expect(result.message.tool_calls?.[0]?.name).toBe('slow')
  })

  test('a deadline already passed asks nothing', async () => {
    const scripted = scriptedModel([{ content: 'never asked' }])
    const agent = makeAgentModel({
      exec: execution(), agentModel: scripted.model, tools: {}, deadlineAt: Date.now() - 1,
    })

    const result = await agent.invoke('anything')

    expect(scripted.turns()).toBe(0)
    expect(result.expired).toBe(true)
  })

  test('the earlier of the agent\'s and the invoke\'s deadline applies', async () => {
    const scripted = scriptedModel([
      { toolCalls: [{ name: 'slow', args: {} }] },
      { content: 'never asked' },
    ])
    const agent = makeAgentModel({
      exec: execution(), agentModel: scripted.model, tools: { slow: slowTool(120) }, deadlineAt: Date.now() + 60_000,
    })

    const result = await agent.invoke('use the slow tool', { deadlineAt: Date.now() + 40 })

    expect(scripted.turns()).toBe(1)
    expect(result.expired).toBe(true)
  })

  test('without a deadline nothing changes: no signal reaches the model and the result carries no expiry', async () => {
    const scripted = scriptedModel([{ toolCalls: [{ name: 'slow', args: {} }] }, { content: 'finished' }])
    const { plugin, seen } = outcomes()
    const agent = makeAgentModel({
      exec: execution(), agentModel: scripted.model, tools: { slow: slowTool(1) }, plugins: [plugin],
    })

    const result = await agent.invoke('use the slow tool')

    expect(result.message.content).toBe('finished')
    expect('expired' in result).toBe(false)
    expect(scripted.options().every(options => options.signal == null)).toBe(true)
    expect(seen).toEqual([{ status: AgentRunStatus.Ok }])
  })

  test('a deadline far ahead changes no answer and reaches no model call as a signal', async () => {
    const scripted = scriptedModel([{ toolCalls: [{ name: 'slow', args: {} }] }, { content: 'finished' }])
    const agent = makeAgentModel({
      exec: execution(), agentModel: scripted.model, tools: { slow: slowTool(1) }, deadlineAt: Date.now() + 60_000,
    })

    const result = await agent.invoke('use the slow tool')

    expect(result.message.content).toBe('finished')
    expect(result.expired).toBeUndefined()
    expect(scripted.options()).toHaveLength(2)
    expect(scripted.options().every(options => options.signal == null)).toBe(true)
  })
})

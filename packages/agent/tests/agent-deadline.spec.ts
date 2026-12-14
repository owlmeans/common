import { describe, expect, test } from 'bun:test'
import { tool } from '@langchain/core/tools'
import type { BaseChatModel } from '@langchain/core/language_models/chat_models'
import { AIMessage, AIMessageChunk, ToolMessage } from '@langchain/core/messages'
import * as z from 'zod'
import { ExecutionLevel } from '@owlmeans/llm-common'
import type { Execution } from '@owlmeans/llm'
import { AgentRunStatus } from '@owlmeans/agent-common'
import { AGENT_EXPIRED_NOTE, makeAgentModel } from '../src/index.js'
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

/** A model whose every answer takes `delayMs` — and that stops answering when its call's signal aborts, as a provider client does. */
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
  test('a model call still answering at the deadline is cut, and the run ends expired with what it did', async () => {
    const slow = slowModel(5_000)
    const { plugin, seen } = outcomes()
    const agent = makeAgentModel({
      exec: execution(), agentModel: slow.model, tools: {}, plugins: [plugin], deadlineAt: Date.now() + 60,
    })

    const startedAt = Date.now()
    const result = await agent.invoke('take your time')

    expect(Date.now() - startedAt).toBeLessThan(2_000)
    expect(result.expired).toBe(true)
    expect(result.stopped).toBeUndefined()
    expect(slow.asked()).toBe(1)
    expect(slow.signals()[0]).toBeInstanceOf(AbortSignal)
    // Nothing answered before the deadline: the transcript is the opening alone.
    expect(result.messages).toHaveLength(1)
    expect(seen).toEqual([{ status: AgentRunStatus.Ok, note: AGENT_EXPIRED_NOTE }])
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
    const slow = slowModel(5_000)
    const agent = makeAgentModel({
      exec: execution(), agentModel: slow.model, tools: {}, deadlineAt: Date.now() + 60_000,
    })

    const startedAt = Date.now()
    const result = await agent.invoke('take your time', { deadlineAt: Date.now() + 50 })

    expect(Date.now() - startedAt).toBeLessThan(2_000)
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

  test('a deadline far ahead is handed to every model call as its signal and changes no answer', async () => {
    const scripted = scriptedModel([{ toolCalls: [{ name: 'slow', args: {} }] }, { content: 'finished' }])
    const agent = makeAgentModel({
      exec: execution(), agentModel: scripted.model, tools: { slow: slowTool(1) }, deadlineAt: Date.now() + 60_000,
    })

    const result = await agent.invoke('use the slow tool')

    expect(result.message.content).toBe('finished')
    expect(result.expired).toBeUndefined()
    expect(scripted.options()).toHaveLength(2)
    expect(scripted.options().every(options => options.signal instanceof AbortSignal)).toBe(true)
  })
})

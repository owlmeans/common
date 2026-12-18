import { describe, expect, test } from 'bun:test'
import { tool } from '@langchain/core/tools'
import * as z from 'zod'
import { ExecutionLevel } from '@owlmeans/llm-common'
import type { Execution } from '@owlmeans/llm'
import { makeAgentModel } from '../src/index.js'
import type { AgentToolSet } from '../src/index.js'
import { scriptedModel } from './_tools/model.js'

const execution = (): Execution => ({
  level: ExecutionLevel.Helper,
  purpose: { dedication: 'project:p1' },
  policy: { effort: 'standard' as never },
  prompt: { role: 'You are a test agent.' },
  models: (() => { throw new Error('unused') }) as never,
} as unknown as Execution)

const echo = tool(
  async ({ value }: { value: string }) => `echoed:${value}`,
  { name: 'echo', description: 'Echoes its argument.', schema: z.object({ value: z.string() }) },
) as unknown as AgentToolSet[string]

describe('agent — model fallbacks', () => {
  test('a provider failure asks the same round of the fallback, and the run stays on it', async () => {
    const primary = scriptedModel([{ error: '529 overloaded' }], { modelName: 'primary-model' })
    const fallback = scriptedModel([
      { toolCalls: [{ name: 'echo', args: { value: 'hi' } }] },
      { content: 'finished on the fallback' },
    ], { modelName: 'fallback-model' })
    const billed: Array<string | undefined> = []
    const agent = makeAgentModel({
      exec: execution(), agentModel: primary.model, tools: { echo }, fallbacks: [fallback.model],
      spectate: async (_input, _message, _action, _turn, _startedAt, model) => { billed.push(model) },
    })

    const result = await agent.invoke('use the tool')

    expect(result.message.content).toBe('finished on the fallback')
    expect(primary.turns()).toBe(1)
    expect(fallback.turns()).toBe(2)
    // The fallback is asked the round the primary failed, with the run's tools bound to it.
    expect(fallback.asked()[0]).toHaveLength(primary.asked()[0]!.length)
    expect(fallback.bound()[0]).toEqual(['echo'])
    // Billing names the model that answered.
    expect(billed).toEqual(['fallback-model', 'fallback-model'])
  })

  test('the fallbacks are tried in order', async () => {
    const primary = scriptedModel([{ error: 'connection reset' }])
    const first = scriptedModel([{ error: 'connection reset again' }])
    const second = scriptedModel([{ content: 'third time lucky' }])
    const agent = makeAgentModel({
      exec: execution(), agentModel: primary.model, tools: {}, fallbacks: [first.model, second.model],
    })

    const result = await agent.invoke('anything')

    expect(result.message.content).toBe('third time lucky')
    expect([primary.turns(), first.turns(), second.turns()]).toEqual([1, 1, 1])
  })

  test('the last failure fails the run when every fallback failed', async () => {
    const primary = scriptedModel([{ error: 'down' }])
    const fallback = scriptedModel([{ error: 'also down' }])
    const agent = makeAgentModel({
      exec: execution(), agentModel: primary.model, tools: {}, fallbacks: [fallback.model],
    })

    await expect(agent.invoke('anything')).rejects.toThrow('also down')
  })

  test('a fatal error never switches', async () => {
    const primary = scriptedModel([{ error: 'insufficient balance' }])
    const fallback = scriptedModel([{ content: 'should not answer' }])
    const agent = makeAgentModel({
      exec: execution(), agentModel: primary.model, tools: {}, fallbacks: [fallback.model],
      fatal: e => (e as Error).message.includes('balance'),
    })

    await expect(agent.invoke('anything')).rejects.toThrow('insufficient balance')
    expect(fallback.turns()).toBe(0)
  })

  test('without fallbacks a provider failure fails the run, as before', async () => {
    const primary = scriptedModel([{ error: 'down' }])
    const agent = makeAgentModel({ exec: execution(), agentModel: primary.model, tools: {} })

    await expect(agent.invoke('anything')).rejects.toThrow('down')
    expect(primary.turns()).toBe(1)
  })
})

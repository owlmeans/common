import { afterEach, beforeEach, describe, expect, spyOn, test } from 'bun:test'
import { ExecutionLevel } from '@owlmeans/llm-common'
import { AIMessageChunk } from '@langchain/core/messages'
import { ANSWER_CUT_SHORT, openAiPlugin, RATE_LIMIT_WAIT_BUDGET_MS, rateLimitHelper } from '@owlmeans/llm'
import type { Execution } from '@owlmeans/llm'
import { AGENT_DISCARDED_RETRIES, makeAgentModel } from '../src/index.js'
import { makeBusyWait } from '../src/helpers/busy.js'
import { scriptedModel } from './_tools/model.js'

const BUSY = '429 All credentials for model test-model are cooling down'

const execution = (): Execution => ({
  level: ExecutionLevel.Helper,
  purpose: { dedication: 'project:p1' },
  policy: { effort: 'standard' as never },
  prompt: { role: 'You are a test agent.' },
  models: (() => { throw new Error('unused') }) as never,
} as unknown as Execution)

describe('agent — a provider out of capacity', () => {
  let delay: ReturnType<typeof spyOn<typeof rateLimitHelper, 'delayMs'>>
  beforeEach(() => { delay = spyOn(rateLimitHelper, 'delayMs').mockReturnValue(1) })
  afterEach(() => { delay.mockRestore() })

  test('is asked the same round again after a wait, and the run goes on', async () => {
    const primary = scriptedModel([{ error: BUSY }, { error: BUSY }, { content: 'done after all' }])
    const agent = makeAgentModel({ exec: execution(), agentModel: primary.model, tools: {} })

    expect((await agent.invoke('anything')).message.content).toBe('done after all')
    expect(primary.turns()).toBe(3)
    expect(primary.asked()[2]).toHaveLength(primary.asked()[0]!.length)
  })

  test('is waited for only when no other model is left to ask', async () => {
    const primary = scriptedModel([{ error: BUSY }])
    const fallback = scriptedModel([{ error: BUSY }, { content: 'the fallback had room' }])
    const agent = makeAgentModel({ exec: execution(), agentModel: primary.model, tools: {}, fallbacks: [fallback.model] })

    expect((await agent.invoke('anything')).message.content).toBe('the fallback had room')
    expect([primary.turns(), fallback.turns(), delay.mock.calls.length]).toEqual([1, 2, 1])
  })

  test('any other failure fails the run at once', async () => {
    const primary = scriptedModel([{ error: 'connection reset' }])
    const agent = makeAgentModel({ exec: execution(), agentModel: primary.model, tools: {} })

    await expect(agent.invoke('anything')).rejects.toThrow('connection reset')
    expect([primary.turns(), delay.mock.calls.length]).toEqual([1, 0])
  })

  test('a stop or a deadline met while waiting ends the run without another call', async () => {
    const stop = new AbortController()
    const stopped = scriptedModel([{ error: BUSY, before: () => { stop.abort() } }])
    const first = await makeAgentModel({ exec: execution(), agentModel: stopped.model, tools: {} }).invoke('anything', { stop: stop.signal })
    expect([first.stopped, stopped.turns()]).toEqual([true, 1])

    let deadline = Date.now() + 60_000
    delay.mockImplementation(() => { deadline = Date.now() - 1; return 1 })
    const late = scriptedModel([{ error: BUSY }])
    const second = await makeAgentModel({ exec: execution(), agentModel: late.model, tools: {}, deadlineAt: () => deadline }).invoke('anything')
    expect([second.expired, late.turns()]).toEqual([true, 1])
  })
})

describe('agent — an answer cut short on its way', () => {
  /** The stream of a Responses API answer: it begins, brings half a call, and — `whole` — tells its end. */
  const answer = (whole: boolean): AIMessageChunk[] => [
    new AIMessageChunk({ content: '', response_metadata: { model_provider: 'openai', id: 'resp_1' } }),
    new AIMessageChunk({ content: whole ? 'all of it' : '', ...(whole ? {} : { tool_call_chunks: [{ type: 'tool_call_chunk' as const, id: 'c1', name: 'edit', args: '{"path":"a.ts"', index: 0 }] }) }),
    ...(whole ? [new AIMessageChunk({ content: '', response_metadata: { model_provider: 'openai', status: 'completed', output: [] } })] : []),
  ]
  const run = async (script: Array<{ chunks: AIMessageChunk[] }>, fallbacks: ReturnType<typeof scriptedModel>[] = []) => {
    const primary = scriptedModel(script)
    const ran: unknown[] = []
    const edit = { name: 'edit', invoke: async (args: unknown) => { ran.push(args); return 'ok' } }
    const [retries, seen]: [string[], string[]] = [[], []]
    const agent = makeAgentModel({
      exec: execution(), agentModel: primary.model, provider: openAiPlugin, tools: { edit: edit as never }, fallbacks: fallbacks.map(({ model }) => model),
      onRetry: ({ error }) => { retries.push((error as Error).message) }, spectate: async (_input, message) => { seen.push(String(message.content)) },
    })

    return { result: await agent.invoke('anything').catch((e: Error) => e), primary, ran, retries, seen }
  }

  test('is asked again of the same model, and none of its calls runs', async () => {
    const { result, primary, ran, retries, seen } = await run([{ chunks: answer(false) }, { chunks: answer(true) }], [scriptedModel([{ content: 'never asked' }])])

    expect((result as { message: { content: string } }).message.content).toBe('all of it')
    expect([primary.turns(), ran]).toEqual([2, []])
    expect(retries).toEqual([expect.stringContaining(ANSWER_CUT_SHORT)])
    // What was cut off is told to whoever bills it, once.
    expect(seen).toEqual(['', 'all of it'])
  })

  test('is a failed call once it keeps coming', async () => {
    const { result, primary, retries } = await run([{ chunks: answer(false) }])

    expect((result as Error).message).toContain(ANSWER_CUT_SHORT)
    expect([primary.turns(), retries.length]).toEqual([AGENT_DISCARDED_RETRIES + 1, AGENT_DISCARDED_RETRIES])
  })
})

test('the patience of one round is bounded', async () => {
  const waits: number[] = []
  const step = RATE_LIMIT_WAIT_BUDGET_MS / 2
  const busy = makeBusyWait({
    action: 'test', sleep: async ms => { waits.push(ms) }, rateLimit: { isRateLimited: () => true, delayMs: () => step },
  })

  expect([await busy.over(new Error(BUSY)), await busy.over(new Error(BUSY)), await busy.over(new Error(BUSY))]).toEqual([true, true, false])
  expect(waits).toEqual([step, step])
})

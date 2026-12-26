/**
 * A model call whose stream stays silent is cut on its idle limit (`AgentOptions.callIdleMs`).
 *
 * The loop meets a person's stop and its deadline BETWEEN calls only, and gives a call no signal of either. A
 * stream its provider holds open without sending therefore held the run — and a person's stop with it — for as long
 * as the connection lived: a research call that stalled behind a proxy after its first content held a build for
 * seven minutes, until the process was restarted. The one signal a call gets is its own silence.
 */
import { describe, expect, test } from 'bun:test'
import { AIMessageChunk } from '@langchain/core/messages'
import type { BaseChatModel } from '@langchain/core/language_models/chat_models'
import { ExecutionLevel } from '@owlmeans/llm-common'
import type { Execution } from '@owlmeans/llm'
import { AGENT_CALL_STALLED, makeAgentModel, streamHelper } from '../src/index.js'
import { scriptedModel } from './_tools/model.js'

const execution = (): Execution => ({
  level: ExecutionLevel.Helper,
  purpose: { dedication: 'project:p1' },
  policy: { effort: 'standard' as never },
  prompt: { role: 'You are a test agent.' },
  models: (() => { throw new Error('unused') }) as never,
} as unknown as Execution)

const sleep = async (ms: number): Promise<void> => await new Promise(resolve => setTimeout(resolve, ms))

/** A model whose stream sends its chunks `gapMs` apart and then — `hang` — never ends. */
const slowModel = (parts: string[], gapMs: number, hang: boolean) => {
  const seen: { signals: AbortSignal[], asked: number } = { signals: [], asked: 0 }
  const stream = async (_messages: unknown[], options: { signal?: AbortSignal } = {}) => {
    seen.asked += 1
    if (options.signal != null) seen.signals.push(options.signal)

    return (async function* () {
      for (const part of parts) {
        await sleep(gapMs)
        yield new AIMessageChunk({ content: part })
      }
      if (hang) await new Promise<never>(() => {})
    })()
  }
  const model = { bindTools: () => model, stream }

  return { model: model as unknown as BaseChatModel, seen }
}

describe('agent — a call held open in silence', () => {
  test('is cut on its idle limit and fails the run with the stall, its request aborted', async () => {
    const held = slowModel(['thinking'], 5, true)
    const agent = makeAgentModel({ exec: execution(), agentModel: held.model, tools: {}, callIdleMs: 40 })

    const startedAt = Date.now()
    await expect(agent.invoke('anything')).rejects.toThrow(AGENT_CALL_STALLED)

    expect(Date.now() - startedAt).toBeLessThan(2_000)
    expect(held.seen.signals).toHaveLength(1)
    expect(held.seen.signals[0]!.aborted).toBe(true)
  })

  test('goes to the fallback, and the run ends on it', async () => {
    const held = slowModel([], 0, true)
    const fallback = scriptedModel([{ content: 'answered on the fallback' }])
    const agent = makeAgentModel({
      exec: execution(), agentModel: held.model, tools: {}, fallbacks: [fallback.model], callIdleMs: 40,
    })

    const result = await agent.invoke('anything')

    expect(result.message.content).toBe('answered on the fallback')
    expect([held.seen.asked, fallback.turns()]).toEqual([1, 1])
  })

  test('is not a total cap: a stream that keeps sending outlives the limit many times over', async () => {
    const live = slowModel(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'], 25, false)
    const agent = makeAgentModel({ exec: execution(), agentModel: live.model, tools: {}, callIdleMs: 80 })

    const result = await agent.invoke('anything')

    expect(result.message.content).toBe('abcdefgh')
    expect(live.seen.signals[0]!.aborted).toBe(false)
  })

  test('the reader\'s own time on a chunk is not the stream\'s silence, and no limit waits without one', async () => {
    const chunks: string[] = []
    const source = async function* () { yield 'a'; yield 'b' }
    for await (const chunk of streamHelper.guarded(async () => source(), 30)) {
      chunks.push(chunk)
      await sleep(60)
    }
    for await (const chunk of streamHelper.guarded(async () => source(), 0)) chunks.push(chunk)

    expect(chunks).toEqual(['a', 'b', 'a', 'b'])
  })
})

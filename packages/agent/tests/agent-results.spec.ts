import { describe, expect, test } from 'bun:test'
import { ToolMessage, type BaseMessage } from '@langchain/core/messages'
import { tool } from '@langchain/core/tools'
import { ExecutionLevel } from '@owlmeans/llm-common'
import type { Execution } from '@owlmeans/llm'
import { z } from 'zod'
import { makeAgentModel } from '../src/index.js'
import { scriptedModel } from './_tools/model.js'

const execution = (): Execution => ({
  level: ExecutionLevel.Helper,
  purpose: { dedication: 'project:p1' },
  policy: { effort: 'standard' as never },
  prompt: { role: 'You are a test agent.' },
  models: (() => { throw new Error('unused') }) as never,
} as unknown as Execution)

const read = tool(async ({ path }) => `${path}: ${'x'.repeat(100)}`, {
  name: 'read', description: 'Read a file', schema: z.object({ path: z.string() }),
})

const resultsOf = (messages: readonly unknown[]): string[] => (messages as BaseMessage[])
  .filter(message => message instanceof ToolMessage).map(message => String(message.content))

const script = (): Parameters<typeof scriptedModel>[0] => [
  { toolCalls: [{ name: 'read', args: { path: 'a' } }] },
  { toolCalls: [{ name: 'read', args: { path: 'b' } }] },
  { content: 'done' },
]

describe('agent — shortening tool results (shortenResults)', () => {
  test('the new text takes the result\'s place in every later round and in the transcript', async () => {
    const scripted = scriptedModel(script())
    const turns: number[] = []
    const agent = makeAgentModel({
      exec: execution(), agentModel: scripted.model, tools: { read },
      shortenResults: (messages, turn) => {
        turns.push(turn)
        const results = messages.filter(message => message instanceof ToolMessage)
        return results.length < 2 ? null : { [results[0].tool_call_id]: 'a: read before' }
      },
    })

    const result = await agent.invoke('read both')

    expect(turns).toEqual([1, 2])
    expect(resultsOf(scripted.asked()[1])).toEqual([`a: ${'x'.repeat(100)}`])
    expect(resultsOf(scripted.asked()[2])).toEqual(['a: read before', `b: ${'x'.repeat(100)}`])
    expect(resultsOf(result.messages)).toEqual(['a: read before', `b: ${'x'.repeat(100)}`])
    expect(result.messages.map(message => message.getType())).toEqual(['human', 'ai', 'tool', 'ai', 'tool', 'ai'])
  })

  test('a hook that fails or knows no such call leaves every result whole', async () => {
    for (const shortenResults of [() => { throw new Error('no') }, () => ({ nobody: 'x' })]) {
      const scripted = scriptedModel(script())
      const result = await makeAgentModel({ exec: execution(), agentModel: scripted.model, tools: { read }, shortenResults }).invoke('read both')
      expect(resultsOf(result.messages).every(text => text.includes('xxx'))).toBe(true)
      expect(result.message.content).toBe('done')
    }
  })
})

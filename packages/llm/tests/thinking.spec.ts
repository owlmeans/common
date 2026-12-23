import { describe, expect, test } from 'bun:test'
import { AIMessage, HumanMessage } from '@langchain/core/messages'
import { thinkingHelper } from '@owlmeans/llm'

const thought = { type: 'thinking', thinking: '', signature: 'S' }

describe('@owlmeans/llm — thinking left out of replayed history', () => {
  test('drops thinking and redacted thinking, keeps the text, the calls, the id and the usage', () => {
    const calls = [{ id: 'c1', name: 'read', args: { path: 'a' }, type: 'tool_call' as const }]
    const usage = { input_tokens: 1, output_tokens: 2, total_tokens: 3 }
    const message = new AIMessage({
      id: 'm1', content: [thought, { type: 'redacted_thinking', data: 'x' }, { type: 'text', text: 'Looking.' }] as never,
      tool_calls: calls, usage_metadata: usage,
    })
    const bare = thinkingHelper.without(message) as AIMessage

    expect(bare.content).toEqual([{ type: 'text', text: 'Looking.' }])
    expect(bare).toMatchObject({ id: 'm1', tool_calls: calls, usage_metadata: usage })
    expect(message.content).toHaveLength(3)
  })

  test('a message without thinking is the same object; one that was all thinking is never left empty', () => {
    const plain = new AIMessage('text')
    const person = new HumanMessage('hi')
    expect(thinkingHelper.without(plain)).toBe(plain)
    expect(thinkingHelper.without(person)).toBe(person)
    expect(thinkingHelper.without(new AIMessage({ content: [thought] as never })).content).toBe('(empty)')
  })
})

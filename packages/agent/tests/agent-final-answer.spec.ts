import { describe, expect, test } from 'bun:test'
import { tool } from '@langchain/core/tools'
import type { BaseMessage } from '@langchain/core/messages'
import * as z from 'zod'
import { ExecutionLevel } from '@owlmeans/llm-common'
import type { Execution, PromptService } from '@owlmeans/llm'
import { makePromptService } from '@owlmeans/llm'
import type { AgentToolSet } from '../src/index.js'
import { AgentLoopExhaustedError, compactionHelper, makeAgentModel } from '../src/index.js'
import { scriptedModel } from './_tools/model.js'

/**
 * A run out of rounds (`maxTurns`) fails unless its caller asked for an answer (`AgentOptions.finalAnswer`): then the
 * last round's tools are answered, the instruction follows them and ONE call — no tool may run after it — ends the
 * run with what the model learned. A sub-agent with a handful of rounds otherwise ends with nothing exactly when it
 * read the most (viable's research sub-agent: eight single reads, then `loop-exhausted:8`).
 */
let seq = 0
const execution = (): Execution => ({
  level: ExecutionLevel.Helper,
  purpose: { dedication: 'project:p1' },
  policy: { effort: 'standard' as never },
  prompt: { role: 'You are a test agent.' },
  models: (() => { throw new Error('unused') }) as never,
  prompts: () => makePromptService({}, `agent-final-answer-spec-${++seq}`) as PromptService,
} as unknown as Execution)

const reading = (ran: string[]): AgentToolSet => ({
  read_file: tool(async () => {
    ran.push('read_file')

    return 'export const price = 1'
  }, { name: 'read_file', description: 'Reads a file.', schema: z.object({}) }),
} as unknown as AgentToolSet)

const read = { toolCalls: [{ name: 'read_file', args: {} }] }
const textOf = (message: unknown): string => compactionHelper.messageText(message as BaseMessage)

describe('agent — a run out of rounds', () => {
  test('answers once, with no tool run after its rounds, when the caller asked for a final answer', async () => {
    const ran: string[] = []
    const scripted = scriptedModel([read, read, { content: 'The price is 1.' }])

    const result = await makeAgentModel({
      exec: execution(), agentModel: scripted.model, tools: reading(ran), maxTurns: 2, finalAnswer: 'Your rounds are spent: answer now.',
    }).invoke('What is the price?')

    expect(result.exhausted).toBe(true)
    expect(textOf(result.message)).toBe('The price is 1.')
    expect(ran).toEqual(['read_file', 'read_file'])
    expect(scripted.turns()).toBe(3)
    const last = scripted.asked()[2] as BaseMessage[]
    expect(last[last.length - 1]!.getType()).toBe('human')
    expect(textOf(last[last.length - 1])).toBe('Your rounds are spent: answer now.')
    expect(last[last.length - 2]!.getType()).toBe('tool')
  })

  test('drops a tool the final answer still asks for: its text is the answer and nothing more runs', async () => {
    const ran: string[] = []
    const scripted = scriptedModel([read, { content: 'So far: the price is 1.', ...read }, { content: 'never asked' }])

    const result = await makeAgentModel({
      exec: execution(), agentModel: scripted.model, tools: reading(ran), maxTurns: 1, finalAnswer: 'Answer now.',
    }).invoke('What is the price?')

    expect(result.exhausted).toBe(true)
    expect(textOf(result.message)).toBe('So far: the price is 1.')
    expect(result.message.tool_calls ?? []).toEqual([])
    expect(ran).toEqual(['read_file'])
    expect(scripted.turns()).toBe(2)
  })

  test('is not asked of a run that answers within its rounds', async () => {
    const scripted = scriptedModel([read, { content: 'The price is 1.' }])

    const result = await makeAgentModel({
      exec: execution(), agentModel: scripted.model, tools: reading([]), maxTurns: 2, finalAnswer: 'Answer now.',
    }).invoke('What is the price?')

    expect(result.exhausted).toBeUndefined()
    expect(textOf(result.message)).toBe('The price is 1.')
    expect((scripted.asked()[1] as BaseMessage[]).some(message => textOf(message) === 'Answer now.')).toBe(false)
  })

  test('fails as before when no final answer was asked for', async () => {
    const scripted = scriptedModel([read, read, read])

    await expect(makeAgentModel({
      exec: execution(), agentModel: scripted.model, tools: reading([]), maxTurns: 2,
    }).invoke('What is the price?')).rejects.toBeInstanceOf(AgentLoopExhaustedError)
  })
})

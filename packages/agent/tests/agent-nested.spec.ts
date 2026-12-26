import { describe, expect, test } from 'bun:test'
import { tool } from '@langchain/core/tools'
import * as z from 'zod'
import { ExecutionLevel } from '@owlmeans/llm-common'
import type { Execution, PromptService } from '@owlmeans/llm'
import { makePromptService } from '@owlmeans/llm'
import type { AgentResult, AgentToolSet } from '../src/index.js'
import { compactionHelper, createMemoryPipelineRunStore, makeAgentModel, makePipeline } from '../src/index.js'
import { scriptedModel } from './_tools/model.js'

/**
 * An agent run belongs inside a pipeline step, and there it answers what it answers alone: its last message and its
 * whole transcript. The loop reads its own result from its stream; a pipeline runs in another stream mode, which a
 * run inside one of its steps would inherit — its result then read as missing, and every such run answered an empty
 * message over a transcript of its opening alone (a build's research sub-agent found nothing for as long as it
 * existed: SPEC-B1QRQ, six questions, six empty reports).
 */
let seq = 0
const execution = (): Execution => ({
  level: ExecutionLevel.Helper,
  purpose: { dedication: 'project:p1' },
  policy: { effort: 'standard' as never },
  prompt: { role: 'You are a test agent.' },
  models: (() => { throw new Error('unused') }) as never,
  prompts: () => makePromptService({}, `agent-nested-spec-${++seq}`) as PromptService,
} as unknown as Execution)

const tools = (): AgentToolSet => ({
  read_file: tool(async () => 'export const price = 1', { name: 'read_file', description: 'Reads a file.', schema: z.object({}) }),
} as unknown as AgentToolSet)

const ask = async (): Promise<AgentResult> => {
  const scripted = scriptedModel([{ toolCalls: [{ name: 'read_file', args: {} }] }, { content: 'The price is 1.' }])

  return await makeAgentModel({ exec: execution(), agentModel: scripted.model, tools: tools() }).invoke('What is the price?')
}

describe('agent — a run inside a pipeline step', () => {
  test('answers its last message and its whole transcript, as a run on its own does', async () => {
    const alone = await ask()
    let inside: AgentResult | undefined
    const pipeline = makePipeline<Record<string, unknown>, Record<string, never>>({ alias: 'nested', version: 1, steps: [{ step: 'ask' }] }, {
      steps: [{ step: 'ask', run: async () => { inside = await ask() } }],
      runs: createMemoryPipelineRunStore(),
    })
    await pipeline.invoke({}, { runId: 'run-1', deps: {}, scope: 'project-1' })

    expect(compactionHelper.messageText(alone.message)).toBe('The price is 1.')
    expect(inside).toBeDefined()
    expect(compactionHelper.messageText(inside!.message)).toBe('The price is 1.')
    expect(inside!.messages.map(message => message.getType())).toEqual(alone.messages.map(message => message.getType()))
    expect(inside!.messages.map(message => message.getType())).toEqual(['human', 'ai', 'tool', 'ai'])
  })
})

describe('agent — a run inside another run\'s tool', () => {
  test('a sub-agent a tool starts answers its last message to that tool', async () => {
    let heard = ''
    const spawn = tool(async () => {
      heard = compactionHelper.messageText((await ask()).message)

      return heard
    }, { name: 'spawn', description: 'Asks a sub-agent.', schema: z.object({}) })
    const outer = scriptedModel([{ toolCalls: [{ name: 'spawn', args: {} }] }, { content: 'The sub-agent says the price is 1.' }])

    const result = await makeAgentModel({
      exec: execution(), agentModel: outer.model, tools: { spawn } as unknown as AgentToolSet,
    }).invoke('Ask the sub-agent for the price.')

    expect(heard).toBe('The price is 1.')
    expect(compactionHelper.messageText(result.message)).toBe('The sub-agent says the price is 1.')
  })
})

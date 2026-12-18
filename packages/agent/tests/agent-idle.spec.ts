import { describe, expect, test } from 'bun:test'
import type { BaseMessage } from '@langchain/core/messages'
import { HumanMessage } from '@langchain/core/messages'
import { ExecutionLevel } from '@owlmeans/llm-common'
import type { Execution } from '@owlmeans/llm'
import { AGENT_IDLE_NUDGES, AGENT_INBOX_PREFIX, makeAgentModel } from '../src/index.js'
import type { AgentInbox, AgentPlugin } from '../src/index.js'
import { scriptedModel } from './_tools/model.js'

const execution = (): Execution => ({
  level: ExecutionLevel.Helper,
  purpose: { dedication: 'project:p1' },
  policy: { effort: 'standard' as never },
  prompt: { role: 'You are a test agent.' },
  models: (() => { throw new Error('unused') }) as never,
} as unknown as Execution)

const texts = (messages: readonly BaseMessage[]): string[] => messages
  .filter(message => message instanceof HumanMessage)
  .map(message => String(message.content))

describe('agent — the idle hook (onIdle)', () => {
  test('a text re-asks the run where it would end; null lets it end', async () => {
    const scripted = scriptedModel([{ content: 'first answer' }, { content: 'second answer' }])
    const seen: number[] = []
    const agent = makeAgentModel({
      exec: execution(), agentModel: scripted.model, tools: {},
      onIdle: (_run, messages) => {
        seen.push(messages.length)
        return seen.length === 1 ? 'The audit found an open item: finish it.' : null
      },
    })

    const result = await agent.invoke('do the thing')

    expect(scripted.turns()).toBe(2)
    expect(result.message.content).toBe('second answer')
    expect(texts(result.messages)).toEqual(['do the thing', 'The audit found an open item: finish it.'])
    // The hook sees the transcript up to the answer that would end the run.
    expect(seen).toEqual([2, 4])
  })

  test('re-asks at most AGENT_IDLE_NUDGES (3) times by default', async () => {
    const scripted = scriptedModel([{ content: 'I am done' }])
    let asked = 0
    const agent = makeAgentModel({
      exec: execution(), agentModel: scripted.model, tools: {},
      onIdle: () => `nudge ${++asked}`,
    })

    const result = await agent.invoke('do the thing')

    expect(AGENT_IDLE_NUDGES).toBe(3)
    expect(asked).toBe(3)
    expect(scripted.turns()).toBe(4)
    expect(texts(result.messages)).toEqual(['do the thing', 'nudge 1', 'nudge 2', 'nudge 3'])
  })

  test('idleNudges bounds the re-asks', async () => {
    const scripted = scriptedModel([{ content: 'I am done' }])
    const agent = makeAgentModel({
      exec: execution(), agentModel: scripted.model, tools: {}, idleNudges: 1, onIdle: () => 'again',
    })

    await agent.invoke('do the thing')

    expect(scripted.turns()).toBe(2)
  })

  test('the caller\'s hook goes first, then the plugins\' in their order; a failing hook says nothing', async () => {
    const scripted = scriptedModel([{ content: 'done' }, { content: 'really done' }])
    let round = 0
    const late: AgentPlugin = { alias: 'late', order: 90, onIdle: () => round === 1 ? 'from the late plugin' : null }
    const early: AgentPlugin = { alias: 'early', order: 10, onIdle: () => round === 1 ? 'from the early plugin' : null }
    const broken: AgentPlugin = { alias: 'broken', onIdle: async () => { throw new Error('audit unavailable') } }
    const agent = makeAgentModel({
      exec: execution(), agentModel: scripted.model, tools: {}, plugins: [late, broken, early],
      onIdle: () => ++round === 1 ? 'from the caller' : null,
    })

    const result = await agent.invoke('do the thing')

    expect(scripted.turns()).toBe(2)
    expect(texts(result.messages)[1]).toBe('from the caller\n\nfrom the early plugin\n\nfrom the late plugin')
  })

  test('a read-only run asks the caller\'s hook but never a plugin\'s', async () => {
    const scripted = scriptedModel([{ content: 'answer' }, { content: 'second' }])
    let pluginAsked = 0
    let callerAsked = 0
    const writer: AgentPlugin = { alias: 'writer', onIdle: () => { pluginAsked += 1; return 'write more' } }
    const agent = makeAgentModel({
      exec: execution(), agentModel: scripted.model, tools: {}, plugins: [writer], readOnly: { tools: [] },
      onIdle: () => ++callerAsked === 1 ? 'look once more' : null,
    })

    await agent.invoke('what is in the project?')

    expect(pluginAsked).toBe(0)
    expect(callerAsked).toBe(2)
    expect(scripted.turns()).toBe(2)
  })

  test('a nudge never reads the inbox: what the person sent waits for the end, which alone drains and closes it', async () => {
    const scripted = scriptedModel([{ content: 'first' }, { content: 'second' }, { content: 'third' }])
    const calls: string[] = []
    let waiting = ['please also rename it']
    const inbox: AgentInbox = {
      drain: async () => { calls.push('drain'); const out = waiting; waiting = []; return out },
      drainOrClose: async () => { calls.push('drainOrClose'); const out = waiting; waiting = []; return out },
    }
    let nudged = 0
    const agent = makeAgentModel({
      exec: execution(), agentModel: scripted.model, tools: {},
      onIdle: () => ++nudged === 1 ? 'check your work' : null,
    })

    const result = await agent.invoke('do the thing', { inbox })

    expect(scripted.turns()).toBe(3)
    expect(texts(result.messages)).toEqual([
      'do the thing', 'check your work', `${AGENT_INBOX_PREFIX}\n\nplease also rename it`,
    ])
    // The end that found the message went on; the next end found nothing and closed.
    expect(calls.filter(call => call === 'drainOrClose')).toHaveLength(2)
    expect(calls.at(-1)).toBe('drainOrClose')
  })

  test('without hooks the run ends where it always did', async () => {
    const scripted = scriptedModel([{ content: 'done' }, { content: 'never' }])
    const agent = makeAgentModel({ exec: execution(), agentModel: scripted.model, tools: {} })

    await agent.invoke('do the thing')

    expect(scripted.turns()).toBe(1)
  })
})

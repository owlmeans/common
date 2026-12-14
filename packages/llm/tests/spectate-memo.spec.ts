import { describe, expect, test } from 'bun:test'
import { AIMessage, HumanMessage, SystemMessage, ToolMessage } from '@langchain/core/messages'
import { SpectatorContentType } from '@owlmeans/llm-common'
import type { AttributedSpectatorArgument, SpectatorArgument, SpectatorEntryLogged } from '@owlmeans/llm-common'
import { createSpectateMemo, spectate } from '../src/index.js'
import type { LlmSpectator } from '../src/index.js'
import { recordingSpectator } from './context.js'

const SYSTEM = 'You are a careful reviewer. '.repeat(40)
const USAGE = { input_tokens: 120, output_tokens: 8, total_tokens: 128 }

/** What a recording sink stored, read as the extended argument `spectate` builds with options. */
const seen = (recorder: { entries: SpectatorEntryLogged[] }): AttributedSpectatorArgument[] =>
  recorder.entries as AttributedSpectatorArgument[]

/** One conversation's calls: the same system prompt and question, a tool round in between. */
const turns = () => {
  const system = new SystemMessage(SYSTEM)
  const question = new HumanMessage('Review src/a.ts')
  const call = new AIMessage({ content: '', tool_calls: [{ id: 'c1', name: 'read', args: { paths: ['src/a.ts'] } }], usage_metadata: USAGE })
  const result = new ToolMessage({ tool_call_id: 'c1', content: 'export const a = 1' })

  return { system, question, call, result }
}

describe('helpers/spectate — without a memo', () => {
  test('the entry is byte-identical to the one spectate always wrote', async () => {
    const { system, question, call, result } = turns()
    const input = [system, question, call, result]
    const answer = new AIMessage({ content: 'Looks fine.', usage_metadata: USAGE })
    const legacy = recordingSpectator()
    const bare = recordingSpectator()
    const empty = recordingSpectator()

    await spectate(legacy, 'ask')(input, answer, 'review', 1, 1000, 'model-a')
    await spectate(bare, 'ask', undefined)(input, answer, 'review', 1, 1000, 'model-a')
    await spectate(empty, 'ask', {})(input, answer, 'review', 1, 1000, 'model-a')

    const bytes = JSON.stringify(seen(legacy)[0])
    expect(JSON.stringify(seen(bare)[0])).toBe(bytes)
    expect(JSON.stringify(seen(empty)[0])).toBe(bytes)
    expect(bytes).not.toContain('"fingerprint"')
    expect(bytes).not.toContain('"ref"')
    expect(bytes).not.toContain('"attribution"')
    // The fields and their order, exactly as the sink has always received them.
    expect(Object.keys(seen(legacy)[0]!)).toEqual(['id', 'kind', 'model', 'purpose', 'timestamp', 'action', 'retries', 'startedAt', 'messages'])
    expect(seen(legacy)[0]!.messages[0]!.raw).toBe(JSON.stringify({ message: system, content: system.content, meta: system.response_metadata }))
  })

  test('a repeated message is emitted in full every time', async () => {
    const spectator = recordingSpectator()
    const { system, question } = turns()
    await spectate(spectator, 'ask')([system, question], new AIMessage('one'), 'a', 0)
    await spectate(spectator, 'ask')([system, question], new AIMessage('two'), 'a', 0)

    expect(seen(spectator)[1]!.messages[0]!.content).toBe(SYSTEM)
  })
})

describe('helpers/spectate — with a memo', () => {
  test('repeated content is emitted once; later calls carry a reference by fingerprint', async () => {
    const spectator = recordingSpectator()
    const memo = createSpectateMemo()
    const { system, question, call, result } = turns()

    await spectate(spectator, 'ask', { memo })([system, question], call, 'review', 0)
    await spectate(spectator, 'ask', { memo })([system, question, call, result], new AIMessage('Looks fine.'), 'review', 0)

    const [first, second] = seen(spectator)
    const fingerprints = first!.messages.map(message => message.fingerprint)
    expect(fingerprints.every(fingerprint => /^[0-9a-f]{64}$/.test(fingerprint ?? ''))).toBe(true)
    expect(new Set(fingerprints).size).toBe(3)
    expect(first!.messages.map(message => message.ref)).toEqual([undefined, undefined, undefined])
    expect(first!.messages[0]!.content).toBe(SYSTEM)

    // The system prompt and the question again: references, no payload.
    const [systemRef, questionRef, callRef, tool, answer] = second!.messages
    expect(systemRef).toEqual({ type: 'system', callType: 'ask', content: '', contentType: SpectatorContentType.Text, fingerprint: fingerprints[0]!, ref: true })
    expect(questionRef).toEqual({ type: 'human', callType: 'ask', content: '', contentType: SpectatorContentType.Text, fingerprint: fingerprints[1]!, ref: true })
    // The tool call that completed the first call, sent back as a prompt: the same message, so a
    // reference to the completion — its usage kept.
    expect(callRef!.ref).toBe(true)
    expect(callRef!.fingerprint).toBe(fingerprints[2]!)
    expect(callRef!.raw).toBeUndefined()
    expect(callRef!.usage).toEqual(expect.objectContaining(USAGE))
    // New content is emitted in full, fingerprinted.
    expect(tool!.ref).toBeUndefined()
    expect(tool!.content).toBe('export const a = 1')
    expect(tool!.fingerprint).toMatch(/^[0-9a-f]{64}$/)
    expect(answer!.content).toBe('Looks fine.')
    expect(answer!.ref).toBeUndefined()
    expect(JSON.stringify(second)).not.toContain('careful reviewer')
  })

  test('the same content in one entry is emitted once', async () => {
    const spectator = recordingSpectator()
    await spectate(spectator, 'ask', { memo: createSpectateMemo() })(
      [new HumanMessage('again'), new HumanMessage('again')], new AIMessage('ok'), 'twice', 0,
    )

    const [first, second] = seen(spectator)[0]!.messages
    expect(first!.content).toBe('again')
    expect(second).toEqual({ type: 'human', callType: 'ask', content: '', contentType: SpectatorContentType.Text, fingerprint: first!.fingerprint!, ref: true })
  })

  test('the fingerprint tells messages with the same text apart by what else they carry', async () => {
    const spectator = recordingSpectator()
    const memo = createSpectateMemo()
    const callA = new AIMessage({ content: '', tool_calls: [{ id: 'a', name: 'read', args: { paths: ['a.ts'] } }] })
    const callB = new AIMessage({ content: '', tool_calls: [{ id: 'b', name: 'read', args: { paths: ['b.ts'] } }] })
    await spectate(spectator, 'ask', { memo })([callA], new AIMessage('1'), 'x', 0)
    await spectate(spectator, 'ask', { memo })([callB], new AIMessage('2'), 'x', 0)

    const second = seen(spectator)[1]!.messages[0]!
    expect(second.ref).toBeUndefined()
    expect(second.raw).toContain('b.ts')
    expect(second.fingerprint).not.toBe(seen(spectator)[0]!.messages[0]!.fingerprint)
  })

  test('the fingerprint is stable: a new memo and new message objects give the same one', async () => {
    const one = recordingSpectator()
    const two = recordingSpectator()
    await spectate(one, 'ask', { memo: createSpectateMemo() })([new HumanMessage('same')], new AIMessage('a'), 'x', 0)
    await spectate(two, 'invoke', { memo: createSpectateMemo() })([new HumanMessage('same')], new AIMessage('b'), 'y', 3)

    expect(seen(two)[0]!.messages[0]!.fingerprint).toBe(seen(one)[0]!.messages[0]!.fingerprint!)
  })

  test('nothing a sink refused is remembered: the next call emits it in full', async () => {
    const memo = createSpectateMemo()
    const kept = recordingSpectator()
    let refuse = true
    const flaky: LlmSpectator = {
      log: async (arg: SpectatorArgument): Promise<SpectatorEntryLogged> => {
        if (refuse) {
          refuse = false
          throw new Error('sink down')
        }
        return await kept.log(arg)
      },
    }
    const system = new SystemMessage(SYSTEM)

    await expect(spectate(flaky, 'ask', { memo })([system], new AIMessage('a'), 'x', 0)).rejects.toThrow('sink down')
    await spectate(flaky, 'ask', { memo })([system], new AIMessage('b'), 'x', 1)

    expect(seen(kept)[0]!.messages[0]!.content).toBe(SYSTEM)
    expect(seen(kept)[0]!.messages[0]!.ref).toBeUndefined()
  })

  test('a plain Set serves as a memo', async () => {
    const spectator = recordingSpectator()
    const memo = new Set<string>()
    await spectate(spectator, 'ask', { memo })([new HumanMessage('q')], new AIMessage('a'), 'x', 0)
    await spectate(spectator, 'ask', { memo })([new HumanMessage('q')], new AIMessage('b'), 'x', 0)

    expect(memo.size).toBe(3)
    expect(seen(spectator)[1]!.messages[0]!.ref).toBe(true)
  })
})

describe('helpers/spectate — attribution', () => {
  test('is handed to the sink unchanged, after the existing fields; absent, no key at all', async () => {
    const args: AttributedSpectatorArgument[] = []
    const recording = recordingSpectator()
    const spectator: LlmSpectator = { log: async arg => { args.push(arg); return await recording.log(arg) } }
    const attribution = { rootRun: 'run-1', attempt: 2, step: 'slices', slice: 'story-3', item: 'crit:C1', phase: 'produce' }
    await spectate(spectator, 'ask', { attribution })([new HumanMessage('q')], new AIMessage('a'), 'x', 0, 5, 'model-a')
    await spectate(spectator, 'ask')([new HumanMessage('q')], new AIMessage('a'), 'x', 0, 5, 'model-a')

    expect(args[0]!.attribution).toBe(attribution)
    expect(Object.keys(args[0]!)).toEqual(['action', 'retries', 'startedAt', 'messages', 'model', 'attribution'])
    expect(Object.keys(args[1]!)).toEqual(['action', 'retries', 'startedAt', 'messages', 'model'])
    expect(seen(recording)[0]!.attribution).toEqual(attribution)
  })
})

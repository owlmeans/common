import { describe, expect, test } from 'bun:test'
import { AIMessage, ToolMessage, type MessageFieldWithRole } from '@langchain/core/messages'
import { EMPTY_CONTENT_STUB, JSON_INSTRUCTION, NO_THINK_DIRECTIVE } from '../src/consts.js'
import { streamUtils } from '../src/utils/stream.js'
import { promptUtils } from '../src/utils/prompt.js'
import { schemaUtils } from '../src/utils/schema.js'
import { attemptUtils } from '../src/utils/attempts.js'
import type { CallAttemptsParams } from '../src/utils/attempts/types.js'
import { refusalUtils } from '../src/utils/refusal.js'
import { LlmModelError } from '../src/errors.js'

/**
 * Internal utilities — deliberately not part of the package surface (`utils/` is
 * library-private; `helpers/` is what a consumer may use alongside a model), so they are
 * imported from source.
 */

describe('utils/prompt — JSON mention', () => {
  test('appends the instruction when nothing mentions JSON', () => {
    const msgs: MessageFieldWithRole[] = [{ role: 'user', content: 'Describe the project' }]
    promptUtils.ensureJsonMention(msgs)
    expect(msgs).toHaveLength(1)
    expect(msgs[0]!.content).toBe(`Describe the project\n${JSON_INSTRUCTION}`)
  })

  test('leaves the prompt alone when JSON is already mentioned, in any casing', () => {
    const msgs: MessageFieldWithRole[] = [{ role: 'user', content: 'Answer as JSON please' }]
    promptUtils.ensureJsonMention(msgs)
    expect(msgs[0]!.content).toBe('Answer as JSON please')
  })

  test('finds the mention inside structured content blocks', () => {
    const msgs = [{ role: 'user', content: [{ type: 'text', text: 'reply in json' }] }] as unknown as MessageFieldWithRole[]
    promptUtils.ensureJsonMention(msgs)
    expect(msgs).toHaveLength(1)
  })

  test('pushes a new message when the last one cannot be appended to', () => {
    const msgs = [{ role: 'user', content: [{ type: 'text', text: 'look at this' }] }] as unknown as MessageFieldWithRole[]
    promptUtils.ensureJsonMention(msgs)
    expect(msgs).toHaveLength(2)
    expect(msgs[1]!.content).toBe(JSON_INSTRUCTION)
  })
})

describe('utils/prompt — thinking suppression', () => {
  test('injects the soft switch only when the config asks for it', () => {
    const off: MessageFieldWithRole[] = [{ role: 'user', content: 'hi' }]
    promptUtils.applyNoThink(off, undefined)
    expect(off[0]!.content).toBe('hi')

    const on: MessageFieldWithRole[] = [{ role: 'user', content: 'hi' }]
    promptUtils.applyNoThink(on, true)
    expect(on[0]!.content).toBe(`hi\n${NO_THINK_DIRECTIVE}`)
  })

  test('is idempotent', () => {
    const msgs: MessageFieldWithRole[] = [{ role: 'user', content: 'hi' }]
    promptUtils.applyNoThink(msgs, true)
    promptUtils.applyNoThink(msgs, true)
    expect(msgs[0]!.content).toBe(`hi\n${NO_THINK_DIRECTIVE}`)
  })
})

describe('utils/prompt — blank content sanitization', () => {
  test('drops a whitespace-only user message and keeps the rest', () => {
    const msgs: MessageFieldWithRole[] = [
      { role: 'user', content: 'the task' },
      { role: 'user', content: '\n\n  ' },
      { role: 'user', content: 'the file' },
    ]
    promptUtils.dropBlankContent(msgs)
    expect(msgs.map(m => m.content)).toEqual(['the task', 'the file'])
  })

  test('filters blank text blocks out of block arrays, keeping non-text blocks', () => {
    const msgs: MessageFieldWithRole[] = [{
      role: 'user',
      content: [
        { type: 'text', text: '  \n' },
        { type: 'text', text: 'kept' },
        { type: 'image_url', image_url: { url: 'data:,x' } },
      ],
    }]
    promptUtils.dropBlankContent(msgs)
    expect(msgs).toHaveLength(1)
    expect(msgs[0]!.content).toEqual([
      { type: 'text', text: 'kept' },
      { type: 'image_url', image_url: { url: 'data:,x' } },
    ])
  })

  test('removes a message whose block array becomes empty', () => {
    const msgs: MessageFieldWithRole[] = [
      { role: 'user', content: 'the task' },
      { role: 'user', content: [{ type: 'text', text: ' ' }] },
    ]
    promptUtils.dropBlankContent(msgs)
    expect(msgs.map(m => m.content)).toEqual(['the task'])
  })

  test('stubs a blank tool result instead of dropping it', () => {
    const msgs = [
      { role: 'user', content: 'run it' },
      new ToolMessage({ tool_call_id: 'call_1', content: '  ' }),
    ] as MessageFieldWithRole[]
    promptUtils.dropBlankContent(msgs)
    expect(msgs).toHaveLength(2)
    expect((msgs[1] as unknown as ToolMessage).content).toBe(EMPTY_CONTENT_STUB)
  })

  test('keeps a blank AI message that carries tool calls, with empty string content', () => {
    const msgs = [
      { role: 'user', content: 'run it' },
      new AIMessage({ content: '\n', tool_calls: [{ id: 'call_1', name: 'run', args: {} }] }),
    ] as MessageFieldWithRole[]
    promptUtils.dropBlankContent(msgs)
    expect(msgs).toHaveLength(2)
    expect((msgs[1] as unknown as AIMessage).content).toBe('')
  })

  test('replaces an all-blank input with a single stub user message', () => {
    const msgs: MessageFieldWithRole[] = [{ role: 'user', content: '   ' }]
    promptUtils.dropBlankContent(msgs)
    expect(msgs).toEqual([{ role: 'user', content: EMPTY_CONTENT_STUB }])
  })
})

describe('utils/prompt — the per-call tail', () => {
  test('a string final message stays a string, the tail after its payload', () => {
    const msgs: MessageFieldWithRole[] = [{ role: 'user', content: 'the task' }]
    promptUtils.appendTail(msgs, 'per-call skill')
    expect(msgs).toEqual([{ role: 'user', content: 'the task\n\nper-call skill' }])
  })

  test('block content gains a text block', () => {
    const msgs = [{ role: 'user', content: [{ type: 'text', text: 'look' }] }] as unknown as MessageFieldWithRole[]
    promptUtils.appendTail(msgs, 'tail')
    expect(msgs[0]!.content).toEqual([{ type: 'text', text: 'look' }, { type: 'text', text: 'tail' }] as never)
  })

  // A tool result keeps its pairing and an assistant turn its authorship: the tail goes after them.
  test('a final tool result or assistant turn is left alone; the tail follows as a user message', () => {
    for (const last of [
      new ToolMessage({ tool_call_id: 'c1', content: 'output' }),
      new AIMessage('an answer'),
    ]) {
      const msgs = [{ role: 'user', content: 'run it' }, last] as MessageFieldWithRole[]
      promptUtils.appendTail(msgs, 'tail')
      expect(msgs).toHaveLength(3)
      expect((msgs[1] as unknown as { content: string }).content).toBe(last.content as string)
      expect(msgs[2]).toEqual({ role: 'user', content: 'tail' })
    }
  })

  test('a blank tail adds nothing', () => {
    const msgs: MessageFieldWithRole[] = [{ role: 'user', content: 'the task' }]
    promptUtils.appendTail(msgs, '  \n')
    expect(msgs).toEqual([{ role: 'user', content: 'the task' }])
  })
})

describe('utils/schema — tool naming and unwrapping', () => {
  test('sanitises a schema title into a provider-acceptable tool name', () => {
    expect(schemaUtils.toToolName('User Story')).toBe('User_Story')
    expect(schemaUtils.toToolName('spec.v2/final')).toBe('spec_v2_final')
    expect(schemaUtils.toToolName('__weird__')).toBe('weird')
  })

  test('falls back to the default name when nothing usable is present', () => {
    expect(schemaUtils.toToolName(undefined)).toBe('extract')
    expect(schemaUtils.toToolName('!!!')).toBe('extract')
  })

  test('unwraps a named envelope, and passes anything else through', () => {
    expect(schemaUtils.unwrapNamed<object>({ spec: { a: 1 } }, 'spec')).toEqual({ a: 1 })
    expect(schemaUtils.unwrapNamed({ a: 1 }, 'spec')).toEqual({ a: 1 })
    expect(schemaUtils.unwrapNamed({ a: 1 }, undefined)).toEqual({ a: 1 })
    expect(schemaUtils.unwrapNamed('plain' as unknown as object, 'spec')).toBe('plain' as unknown as object)
  })
})

describe('utils/stream — idle deadline and duplicate-final-chunk dedup', () => {
  const chunks = (...items: unknown[]): AsyncIterable<unknown> => ({
    async *[Symbol.asyncIterator]() {
      for (const item of items) yield item
    },
  })

  const collect = async (stream: AsyncGenerator<unknown>): Promise<unknown[]> => {
    const out: unknown[] = []
    for await (const chunk of stream) out.push(chunk)
    return out
  }

  test('yields every chunk of a well-behaved stream', async () => {
    const out = await collect(streamUtils.streamWithDeadline(async () => chunks({ a: 1 }, { a: 2 }), 1000))
    expect(out).toEqual([{ a: 1 }, { a: 2 }])
  })

  // Some providers send the final SSE data event twice; concatenating it doubles every
  // string field and corrupts accumulated tool-call arguments.
  test('stops at the first chunk carrying a finish_reason', async () => {
    const final = { response_metadata: { finish_reason: 'stop' } }
    const out = await collect(streamUtils.streamWithDeadline(async () => chunks({ a: 1 }, final, final), 1000))
    expect(out).toEqual([{ a: 1 }, final])
  })

  // The duplicate final event a provider sometimes sends is still never delivered — only the usage
  // that follows a finish is.
  test('a repeated finish after the first is never delivered', async () => {
    const final = { response_metadata: { finish_reason: 'stop' } }
    const out = await collect(streamUtils.streamWithDeadline(async () => chunks(final, final, final), 1000))
    expect(out).toEqual([final])
  })

  test('reads the finish reason out of a combined structured chunk too', () => {
    expect(streamUtils.getChunkFinishReason({ raw: { response_metadata: { finish_reason: 'length' } } })).toBe('length')
    expect(streamUtils.getChunkFinishReason({})).toBeUndefined()
  })

  test('an empty finish_reason does not end the stream early', async () => {
    const out = await collect(streamUtils.streamWithDeadline(
      async () => chunks({ response_metadata: { finish_reason: '' } }, { a: 2 }), 1000
    ))
    expect(out).toHaveLength(2)
  })

  test('a provider that accepts the request and then goes silent is aborted, not awaited forever', async () => {
    const stalled = (signal: AbortSignal): Promise<AsyncIterable<unknown>> => Promise.resolve({
      async *[Symbol.asyncIterator]() {
        yield { a: 1 }
        await new Promise<void>((resolve, reject) => {
          signal.addEventListener('abort', () => reject(new Error('aborted')))
        })
      },
    })

    const started = Date.now()
    await expect(collect(streamUtils.streamWithDeadline(stalled, 60))).rejects.toThrow(/stream-stalled/)
    // The deadline is per-token, so the first chunk re-arms it: expect roughly one window.
    expect(Date.now() - started).toBeLessThan(2000)
  })

  test('an error from the provider itself is surfaced unchanged', async () => {
    const failing = async (): Promise<AsyncIterable<unknown>> => {
      throw new Error('401 unauthorized')
    }
    await expect(collect(streamUtils.streamWithDeadline(failing, 1000))).rejects.toThrow('401 unauthorized')
  })

  test('bounds stream creation even when the provider ignores abort', async () => {
    let signal: AbortSignal | undefined
    const started = Date.now()
    await expect(collect(streamUtils.streamWithDeadline(async received => {
      signal = received
      return await new Promise<AsyncIterable<unknown>>(() => {})
    }, 60))).rejects.toBeInstanceOf(LlmModelError)
    expect(signal?.aborted).toBe(true)
    expect(Date.now() - started).toBeLessThan(1500)
  }, 2000)

  test('bounds iterator reads without waiting for uncooperative cleanup', async () => {
    let signal: AbortSignal | undefined
    let returned = 0
    const iterator: AsyncIterator<unknown> = {
      next: async () => await new Promise<IteratorResult<unknown>>(() => {}),
      return: async () => { returned += 1; return await new Promise<IteratorResult<unknown>>(() => {}) },
    }
    const started = Date.now()
    await expect(collect(streamUtils.streamWithDeadline(async received => {
      signal = received
      return { [Symbol.asyncIterator]: () => iterator }
    }, 60))).rejects.toThrow('stream-stalled')
    expect(signal?.aborted).toBe(true)
    expect(returned).toBe(1)
    expect(Date.now() - started).toBeLessThan(1500)
  }, 2000)

  test('closes a stream created after the deadline without reading late values', async () => {
    let resolveStart!: (stream: AsyncIterable<unknown>) => void
    let reads = 0
    let returned = 0
    const pending = collect(streamUtils.streamWithDeadline(async () => await new Promise<AsyncIterable<unknown>>(resolve => {
      resolveStart = resolve
    }), 60))
    await expect(pending).rejects.toThrow('stream-stalled')
    resolveStart({ [Symbol.asyncIterator]: () => ({
      next: async () => { reads += 1; return { done: false, value: 'late' } },
      return: async () => { returned += 1; throw new Error('late cleanup failure') },
    }) })
    await Bun.sleep(20)
    expect(reads).toBe(0)
    expect(returned).toBe(1)
  }, 2000)

  test('observes a late stream-creation failure after the caller has already failed', async () => {
    let rejectStart!: (error: Error) => void
    const pending = collect(streamUtils.streamWithDeadline(async () => await new Promise<AsyncIterable<unknown>>((_, reject) => {
      rejectStart = reject
    }), 60))
    const failure = await pending.catch(error => error)
    expect(failure).toBeInstanceOf(LlmModelError)
    rejectStart(new Error('late provider failure'))
    await Bun.sleep(20)
    // Bun would fail this spec on an unhandled late rejection.
    expect(failure.message).toContain('stream-stalled')
  }, 2000)

  test('ignores an iterator value arriving after the deadline', async () => {
    let resolveNext!: (item: IteratorResult<unknown>) => void
    let reads = 0
    let returned = 0
    const received: unknown[] = []
    const iterator: AsyncIterator<unknown> = {
      next: async () => { reads += 1; return await new Promise<IteratorResult<unknown>>(resolve => { resolveNext = resolve }) },
      return: async () => { returned += 1; return { done: true, value: undefined } },
    }
    const pending = (async () => {
      for await (const value of streamUtils.streamWithDeadline(async () => ({ [Symbol.asyncIterator]: () => iterator }), 60)) received.push(value)
    })()
    await expect(pending).rejects.toThrow('stream-stalled')
    resolveNext({ done: false, value: 'late' })
    await Bun.sleep(20)
    expect(received).toEqual([])
    expect(reads).toBe(1)
    expect(returned).toBe(1)
  }, 2000)

  test('allows active streams to exceed multiple idle windows', async () => {
    let signal: AbortSignal | undefined
    const started = Date.now()
    const output = await collect(streamUtils.streamWithDeadline(async received => {
      signal = received
      return { async *[Symbol.asyncIterator]() {
        for (let i = 0; i < 12; i += 1) { await Bun.sleep(20); yield i }
      } }
    }, 100))
    expect(output).toEqual(Array.from({ length: 12 }, (_, i) => i))
    expect(Date.now() - started).toBeGreaterThan(200)
    expect(signal?.aborted).toBe(false)
  }, 3000)

  test('a terminal chunk is delivered even when iterator cleanup never settles', async () => {
    let signal: AbortSignal | undefined
    let returned = 0
    const final = { response_metadata: { finish_reason: 'stop' } }
    const output = await collect(streamUtils.streamWithDeadline(async received => {
      signal = received
      return { [Symbol.asyncIterator]: () => ({
        next: async () => ({ done: false, value: final }),
        return: async () => { returned += 1; return await new Promise<IteratorResult<unknown>>(() => {}) },
      }) }
    }, 60))
    expect(output).toEqual([final])
    expect(signal?.aborted).toBe(true)
    expect(returned).toBe(1)
  }, 2000)

  test('consumer cancellation aborts the provider and observes cleanup failures', async () => {
    let signal: AbortSignal | undefined
    let reads = 0
    let returned = 0
    const stream = streamUtils.streamWithDeadline(async received => {
      signal = received
      return { [Symbol.asyncIterator]: () => ({
        next: async () => { reads += 1; return { done: false, value: 'first' } },
        return: async () => { returned += 1; throw new Error('cleanup failure') },
      }) }
    }, 60)
    expect(await stream.next()).toEqual({ done: false, value: 'first' })
    expect((await stream.return(undefined)).done).toBe(true)
    expect(signal?.aborted).toBe(true)
    await Bun.sleep(80)
    expect(reads).toBe(1)
    expect(returned).toBe(1)
  }, 2000)
})

describe('utils/stream — the usage drain after a finish', () => {
  const final = { content: '', response_metadata: { finish_reason: 'stop' } }
  const usage = { content: '', usage_metadata: { input_tokens: 5, output_tokens: 2, total_tokens: 7 } }
  const drain = { reads: 8, windowMs: 50 }

  const collect = async (stream: AsyncGenerator<unknown>): Promise<unknown[]> => {
    const out: unknown[] = []
    for await (const chunk of stream) out.push(chunk)
    return out
  }
  const scripted = (items: unknown[], after: () => Promise<IteratorResult<unknown>>) => {
    let at = 0
    let reads = 0
    const iterator: AsyncIterator<unknown> = {
      next: async () => {
        reads += 1
        return at < items.length ? { done: false, value: items[at++] } : await after()
      },
      return: async () => ({ done: true, value: undefined }),
    }
    return { start: async () => ({ [Symbol.asyncIterator]: () => iterator }), reads: () => reads }
  }

  // Chat Completions sends the token counts in a chunk of their own AFTER the finish; stopping at
  // the finish billed the call as nothing.
  test('a usage-only chunk after the finish is delivered', async () => {
    const out = await collect(streamUtils.streamWithDeadline(async () => ({
      async *[Symbol.asyncIterator]() { yield { content: 'hi' }; yield final; yield usage },
    }), 1000, drain))
    expect(out).toEqual([{ content: 'hi' }, final, usage])
  })

  test('content or a tool-call chunk after the finish is never delivered', async () => {
    const late = { content: 'late', usage_metadata: { input_tokens: 1, output_tokens: 1, total_tokens: 2 } }
    const tool = { content: '', tool_call_chunks: [{ name: 'x', args: '{}', index: 0 }], usage_metadata: usage.usage_metadata }
    const out = await collect(streamUtils.streamWithDeadline(async () => ({
      async *[Symbol.asyncIterator]() { yield final; yield late; yield tool; yield usage },
    }), 1000, drain))
    expect(out).toEqual([final, usage])
  })

  test('a stream that goes silent after the finish ends quietly within the fixed window', async () => {
    const { start } = scripted([final], () => new Promise<IteratorResult<unknown>>(() => {}))
    const started = Date.now()
    expect(await collect(streamUtils.streamWithDeadline(start, 1000, drain))).toEqual([final])
    expect(Date.now() - started).toBeLessThan(1000)
  }, 2000)

  test('a provider error after the finish ends the stream quietly', async () => {
    const { start } = scripted([final], async () => { throw new Error('connection reset') })
    expect(await collect(streamUtils.streamWithDeadline(start, 1000, drain))).toEqual([final])
  })

  test('at most the drain\'s reads after the finish', async () => {
    const { start, reads } = scripted([final], async () => ({ done: false, value: { content: 'noise' } }))
    expect(await collect(streamUtils.streamWithDeadline(start, 1000, drain))).toEqual([final])
    expect(reads()).toBe(1 + drain.reads)
  })
})

describe('why an attempt failed', () => {
  const ladder = [{ index: 0 }] as unknown as CallAttemptsParams['ladder']
  const attempts = () => attemptUtils.of({ ladder, seed: 0, retries: 3 } as CallAttemptsParams)

  test('the attempt after a refusal says what the schema refused, and the first says nothing', () => {
    const call = attempts()
    expect(call.at(0).reason).toBeUndefined()
    const refusal = refusalUtils.rejectionOf([
      { instancePath: '/skills/0', keyword: 'required', params: { missingProperty: 'details' }, schemaPath: '', message: '' },
    ])
    expect(call.at(call.next(0, refusal)).reason).toBe('validation-failed:/skills/0 required details')
  })

  test('nothing the model wrote is repeated, and a network failure keeps its own words', () => {
    expect(refusalUtils.failureOf(new LlmModelError('empty-content:{"secret":"text"}...'))).toBe('empty-content')
    expect(refusalUtils.failureOf(new LlmModelError('filter-rejected:the whole answer'))).toBe('filter-rejected')
    expect(refusalUtils.failureOf(new Error('Connection error.\n at x'))).toBe('Error: Connection error.')
  })
})

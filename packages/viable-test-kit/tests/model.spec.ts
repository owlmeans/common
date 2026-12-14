import { afterAll, afterEach, beforeAll, describe, expect, test } from 'bun:test'
import { tool } from '@langchain/core/tools'
import type { BaseChatModel } from '@langchain/core/language_models/chat_models'
import type { JSONSchemaType } from 'ajv'
import { configureLog, logConfig } from '@owlmeans/log'
import { ModelProvider } from '@owlmeans/llm-common'
import { makeLlmModel, makeLlmService } from '@owlmeans/llm'
import type { LlmSpectator, ModelConfig } from '@owlmeans/llm'
import { connectFakeModel, FakeModelError, FakeModelScriptError, startFakeModel } from '../src/model/index.js'
import type { FakeModelServer } from '../src/model/index.js'

/**
 * The fake model on the generic chat-completions wire, driven through `@owlmeans/llm`'s own
 * `compatible` plugin — the real client, the real wire, over loopback. Offline.
 */

interface Specified {
  title: string
  summary: string
}

const SpecifiedSchema: JSONSchemaType<Specified> = {
  type: 'object',
  title: 'Specified',
  properties: { title: { type: 'string' }, summary: { type: 'string' } },
  required: ['title', 'summary'],
  additionalProperties: false,
}

const KEY = 'kit-spec-key-0123456789abcdef'
const nullSpectator = { log: async () => undefined } as unknown as LlmSpectator

let level: ReturnType<typeof logConfig>['level']
let fake: FakeModelServer

beforeAll(async () => {
  level = logConfig().level
  configureLog({ level: 'silent' })
  fake = await startFakeModel({ key: KEY })
})
afterAll(async () => {
  await fake.stop()
  configureLog({ level })
})
afterEach(async () => { await fake.reset() })

/** A base model whose client never retries, so a refusal surfaces at once. */
const baseModel = (extra: Partial<ModelConfig> = {}): BaseChatModel => {
  const service = makeLlmService({
    models: () => [{
      alias: 'fake', provider: ModelProvider.Compatible, model: 'scripted-model', secret: KEY, baseUrl: fake.url, ...extra,
    }],
  }, `kit-model-spec-${Math.random().toString(36).slice(2)}`)
  const model = service.getModel('fake', {}, true) as BaseChatModel & {
    lc_kwargs: { maxRetries?: number }
    caller: { maxRetries: number }
  }
  model.lc_kwargs.maxRetries = 0
  model.caller.maxRetries = 0

  return model
}

const llmOf = (extra: Partial<ModelConfig> = {}) =>
  makeLlmModel({ model: baseModel(extra), purpose: { type: 'kit-spec' }, retries: 1 }, nullSpectator)

const reader = () => {
  const runs: string[] = []
  const read = tool(async ({ path }: { path: string }) => {
    runs.push(path)

    return `content of ${path}`
  }, {
    name: 'read', description: 'Read one file of the project.',
    schema: { type: 'object', properties: { path: { type: 'string' } }, required: ['path'] },
  })

  return { read, runs }
}

const post = async (body: object, key = KEY): Promise<Response> => await fetch(`${fake.url}/chat/completions`, {
  method: 'POST',
  headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` },
  body: JSON.stringify(body),
})

describe('viable-test-kit — fake model through the compatible plugin', () => {
  test('answers a tool call, then the structured reply the call asked for', async () => {
    const { read, runs } = reader()
    await fake.script([
      { when: { tool: 'read', contains: 'Describe the project' }, reply: { toolCalls: [{ name: 'read', args: { path: 'a.md' } }] } },
      { when: { schema: 'Specified', contains: 'content of a.md' }, reply: { title: 'T', summary: 'S' } },
    ])

    const answer = await llmOf().invoke('Describe the project.', SpecifiedSchema, {
      action: 'kit-tool-round', tools: { tools: [read] },
    })

    expect(answer).toEqual({ title: 'T', summary: 'S' })
    expect(runs).toEqual(['a.md'])
    const calls = await fake.calls()
    expect(calls).toHaveLength(2)
    expect(calls[0]!.tools).toEqual(expect.arrayContaining(['read', 'Specified']))
    expect(calls[0]!.entry).toBe(0)
    expect(calls[1]!.entry).toBe(1)
    expect(calls[1]!.messages.some(message => message.role === 'tool' && message.text.includes('content of a.md'))).toBe(true)
    await fake.assertScripted()
  })

  test('answers a forced-tool structured call (the plugin\'s default mode)', async () => {
    await fake.script([{ when: { schema: 'Specified' }, reply: { title: 'X', summary: 'Y' } }])

    expect(await llmOf().invoke('Name it.', SpecifiedSchema, { action: 'kit-forced' })).toEqual({ title: 'X', summary: 'Y' })
    const [call] = await fake.calls()
    expect(call!.schema).toBe('Specified')
    expect(call!.toolChoice).toBe('Specified')
  })

  test('answers a native JSON-schema call', async () => {
    await fake.script([{ when: { schema: 'Specified' }, reply: { title: 'N', summary: 'M' } }])

    expect(await llmOf({ structuredOutput: true }).invoke('Name it.', SpecifiedSchema, { action: 'kit-native' }))
      .toEqual({ title: 'N', summary: 'M' })
    const [call] = await fake.calls()
    expect(call!.schema).toBe('Specified')
    expect(call!.toolChoice).toBeUndefined()
  })

  test('answers plain text', async () => {
    await fake.script([{ when: { contains: 'Say hello' }, reply: 'Hello.' }])

    expect(await llmOf().ask('Say hello.', { action: 'kit-text' })).toBe('Hello.')
  })

  test('refuses an object reply that does not fit the schema, and the assertion names it', async () => {
    await fake.script([{ when: { schema: 'Specified' }, reply: { title: 1 } }])

    await expect(llmOf().invoke('Name it.', SpecifiedSchema, { action: 'kit-mismatch' })).rejects.toThrow()
    const failure = await fake.assertScripted().then(() => null, (error: unknown) => error)
    expect(failure).toBeInstanceOf(FakeModelError)
    expect(String((failure as Error).message)).toContain('schema')
  })

  test('an unscripted call fails with what was asked, recorded once', async () => {
    await expect(llmOf().ask('What is the capital of Atlantis?', { action: 'kit-unscripted' })).rejects.toThrow()

    const unscripted = await fake.unscripted()
    expect(unscripted).toHaveLength(1)
    expect(unscripted[0]!.status).toBe(500)
    expect(unscripted[0]!.summary).toContain('capital of Atlantis')
    const failure = await fake.assertScripted().then(() => null, (error: unknown) => error as Error)
    expect(failure?.message).toMatch(/unscripted[\s\S]*capital of Atlantis/)
    // Asserted once: the next assertion looks only at later calls.
    await fake.assertScripted()
  })
})

describe('viable-test-kit — fake model wire and control', () => {
  const ask = (text: string, extra: object = {}) => ({ model: 'scripted-model', messages: [{ role: 'user', content: text }], ...extra })

  test('the 500 of an unscripted call names it; a byte-equal retry is marked, not counted', async () => {
    const first = await post(ask('Which planet?'))
    expect(first.status).toBe(500)
    expect(((await first.json()) as { error: { message: string } }).error.message).toStartWith('unscripted model call: ')
    await post(ask('Which planet?'))

    const calls = await fake.calls()
    expect(calls).toHaveLength(2)
    expect(calls[1]!.retryOf).toBe(calls[0]!.index)
    expect(await fake.unscripted()).toHaveLength(1)
    await expect(fake.assertScripted()).rejects.toBeInstanceOf(FakeModelError)
  })

  test('a wrong key is refused with 401 and recorded', async () => {
    await fake.script([{ reply: 'never sent' }])
    const response = await post(ask('Hi'), 'wrong-key')

    expect(response.status).toBe(401)
    expect((await fake.calls())[0]!.refusal).toBe('unauthorized')
    await expect(fake.assertScripted()).rejects.toBeInstanceOf(FakeModelError)
  })

  test('a non-streamed answer is one chat.completion with tool calls', async () => {
    await fake.script([{ when: { tool: 'lookup' }, reply: { toolCalls: [{ name: 'lookup', args: { q: 'x' }, id: 'c1' }] } }])
    const response = await post(ask('Find x', {
      tools: [{ type: 'function', function: { name: 'lookup', parameters: { type: 'object', properties: { q: { type: 'string' } } } } }],
    }))
    const body = await response.json() as {
      object: string
      choices: { finish_reason: string, message: { tool_calls: { id: string, function: { name: string, arguments: string } }[] } }[]
    }

    expect(body.object).toBe('chat.completion')
    expect(body.choices[0]!.finish_reason).toBe('tool_calls')
    expect(body.choices[0]!.message.tool_calls[0]).toMatchObject({ id: 'c1', function: { name: 'lookup', arguments: '{"q":"x"}' } })
  })

  test('tool-call arguments are checked against the declared parameters unless check is false', async () => {
    const tools = [{ type: 'function', function: { name: 'lookup', parameters: { type: 'object', properties: { q: { type: 'string' } }, required: ['q'] } } }]
    await fake.script([{ reply: { toolCalls: [{ name: 'lookup', args: { q: 5 } }] } }])
    expect((await post(ask('Find', { tools }))).status).toBe(500)
    await fake.reset()
    await fake.script([{ reply: { toolCalls: [{ name: 'lookup', args: { q: 5 } }] }, check: false }])
    expect((await post(ask('Find', { tools }))).status).toBe(200)
  })

  test('the most specific entry wins and times counts the calls an entry answers', async () => {
    await fake.script([
      { reply: 'fallback', times: Infinity },
      { when: { contains: 'special' }, reply: 'special answer', times: 2 },
    ])
    const text = async (prompt: string) =>
      ((await (await post(ask(prompt))).json()) as { choices: { message: { content: string } }[] }).choices[0]!.message.content

    expect(await text('a special one')).toBe('special answer')
    expect(await text('another special one')).toBe('special answer')
    expect(await text('a third special one')).toBe('fallback')
  })

  test('more conditions are more specific: an entry naming a tool and text wins over one naming the tool alone', async () => {
    const tools = [{ type: 'function', function: { name: 'lookup', parameters: { type: 'object', properties: {} } } }]
    await fake.script([
      { when: { tool: 'lookup' }, reply: 'tool only', times: Infinity },
      { when: { contains: 'special' }, reply: 'text only', times: Infinity },
      { when: { contains: ['special', 'deep'] }, reply: 'two pieces', times: Infinity },
      { when: { tool: 'lookup', contains: 'special' }, reply: 'tool and text', times: Infinity },
    ])
    const text = async (prompt: string, withTools: boolean) =>
      ((await (await post(ask(prompt, withTools ? { tools } : {}))).json()) as { choices: { message: { content: string } }[] }).choices[0]!.message.content

    expect(await text('a special one', true)).toBe('tool and text')
    expect(await text('a plain one', true)).toBe('tool only')
    expect(await text('a special one', false)).toBe('text only')
    expect(await text('a special deep one', false)).toBe('two pieces')
  })

  test('the per-test reset keeps the entries marked keep', async () => {
    await fake.script([{ when: { contains: 'kept' }, reply: 'kept', keep: true, times: Infinity }, { reply: 'dropped' }])
    await fake.reset({ test: true })

    expect((await post(ask('kept?'))).status).toBe(200)
    expect((await post(ask('other?'))).status).toBe(500)
    await fake.assertScripted().catch(() => undefined)
  })

  test('a script entry it cannot take is refused at once', async () => {
    await expect(fake.script([{ when: { schema: 7 as unknown as string }, reply: 'x' }])).rejects.toBeInstanceOf(FakeModelScriptError)
    await expect(fake.script([{ reply: 'x', times: 0 }])).rejects.toBeInstanceOf(FakeModelScriptError)
  })

  test('a handle through the control API scripts and reads the same fake', async () => {
    const remote = connectFakeModel({ url: fake.url, key: KEY })
    await remote.script([{ when: { contains: 'remote' }, reply: 'from the control API' }])

    expect((await post(ask('remote please'))).status).toBe(200)
    expect((await remote.calls()).map(call => call.entry)).toEqual([0])
    await expect(remote.script([{ reply: 'x', times: -1 }])).rejects.toBeInstanceOf(FakeModelScriptError)
    await remote.reset()
    expect(await fake.calls()).toEqual([])
  })
})

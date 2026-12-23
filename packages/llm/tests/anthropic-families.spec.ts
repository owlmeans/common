import { configureLog, logConfig } from '@owlmeans/log'
import { describe, expect, test } from 'bun:test'
import type { ChatAnthropic } from '@langchain/anthropic'
import { AIMessageChunk } from '@langchain/core/messages'
import type { BaseChatModel } from '@langchain/core/language_models/chat_models'
import type { JSONSchemaType } from 'ajv'
import { ModelEffort, ModelProvider } from '@owlmeans/llm-common'
import { anthropicPlugin, CacheBoundary, makeLlmModel, ThinkingOff, type LlmPlugin, type LlmSpectator, type ModelConfig, anthropicSupportHelper, llmPluginRegistry } from '@owlmeans/llm'
import { toolCallInstruction } from '../src/utils.js'
import { schemaUtils } from '../src/utils/schema.js'

/**
 * The Anthropic families differ in ways that are a 400, not a preference: the off switch for
 * thinking, the effort allowed beside it, and whether a pinned `tool_choice` is accepted. Every
 * shape below is read off the request langchain would send (`invocationParams`), offline.
 */

const build = (config: Partial<ModelConfig>) => anthropicPlugin.build({
  alias: 'spec', secret: 'sk-test', callbacks: [],
  config: { alias: 'spec', provider: ModelProvider.Anthropic, ...config } as ModelConfig,
}) as ChatAnthropic

type Wire = { thinking?: { type: string }, output_config?: { effort?: string }, tool_choice?: unknown, tools?: Array<Record<string, unknown>> }

const TALLY = {
  type: 'object',
  properties: { title: { type: 'string' }, count: { type: 'integer' } },
  required: ['title', 'count'],
  additionalProperties: false,
}

/** The request body for one structured call, built the way `streamStructured` binds the tool. */
const wireOf = (model: ChatAnthropic, config: Partial<ModelConfig>, schema: unknown = TALLY): Wire => {
  const strict = anthropicPlugin.strictTool?.(config, schema) === true
  return model.invocationParams({
    tools: [{ type: 'function', function: { name: 'tally', description: '', parameters: schema, ...(strict ? { strict } : {}) } }],
    tool_choice: anthropicPlugin.toolChoice('tally', config),
  } as never) as unknown as Wire
}

describe('@owlmeans/llm — anthropic thinking off switch per family', () => {
  const cases: Array<[string, ThinkingOff | undefined]> = [
    ['claude-sonnet-5', ThinkingOff.Disabled],
    ['claude-sonnet-5-5', ThinkingOff.BetweenTools],
    ['claude-opus-5', ThinkingOff.Disabled],
    ['claude-opus-4-8', ThinkingOff.Disabled],
    ['claude-opus-5-5', undefined],
    ['claude-opus-5-6', undefined],
    ['claude-sonnet-5-6', undefined],
    ['claude-fable-5', undefined],
    ['claude-fable-5-1', undefined],
    ['claude-mythos-5-1', undefined],
    ['claude-haiku-4-5', undefined],
    ['claude-haiku-5-5', ThinkingOff.Disabled],
  ]

  test('disableThinking sends the model\'s own off switch, or none where every switch is a 400', () => {
    for (const [model, off] of cases) {
      const wire = wireOf(build({ model, disableThinking: true }), { model })
      expect([model, wire.thinking]).toEqual([model, off != null ? { type: off } : undefined])
      expect([model, anthropicSupportHelper.thinkingOffFor({ model, disableThinking: true })]).toEqual([model, off])
    }
  })

  test('without the flag no thinking field is sent to any family', () => {
    for (const [model] of cases) {
      expect([model, wireOf(build({ model }), { model }).thinking]).toEqual([model, undefined])
    }
  })

  test('between_tools goes on the wire alone — no display, budget or binding beside it', () => {
    expect(wireOf(build({ model: 'claude-sonnet-5-5', disableThinking: true }), {}).thinking)
      .toEqual({ type: 'between_tools' })
  })

  test('refine keeps the family\'s switch on every attempt', () => {
    for (const model of ['claude-sonnet-5', 'claude-sonnet-5-5']) {
      const base = build({ model, disableThinking: true })
      const refined = anthropicPlugin.refine({ base, attempt: 2, rungAttempt: 2, maxOutputCap: 64000 }) as ChatAnthropic
      expect([model, wireOf(refined, { model }).thinking]).toEqual([model, wireOf(base, { model }).thinking])
    }
  })
})

describe('@owlmeans/llm — anthropic effort beside the off switch', () => {
  // `between_tools` is accepted at low, medium and high; xhigh or max beside it is a 400.
  test('Sonnet 5.5 with thinking off clamps a requested xhigh to high, and never climbs past it', () => {
    const base = build({ model: 'claude-sonnet-5-5', disableThinking: true, effort: ModelEffort.XHigh })
    expect(wireOf(base, {}).output_config).toEqual({ effort: 'high' })

    const climbed = anthropicPlugin.refine({ base, attempt: 2, rungAttempt: 2, maxOutputCap: 64000 }) as ChatAnthropic
    expect(wireOf(climbed, {}).output_config).toEqual({ effort: 'high' })
    expect(llmPluginRegistry.effortSupportOf({ provider: ModelProvider.Anthropic, model: 'claude-sonnet-5-5', disableThinking: true })?.levels)
      .toEqual([ModelEffort.Low, ModelEffort.Medium, ModelEffort.High])
  })

  test('with thinking on every level is open, and the default stays high', () => {
    const on = build({ model: 'claude-sonnet-5-5', effort: ModelEffort.XHigh })
    expect(wireOf(on, {}).output_config).toEqual({ effort: 'xhigh' })
    expect(llmPluginRegistry.effortSupportOf({ provider: ModelProvider.Anthropic, model: 'claude-sonnet-5-5' })?.default)
      .toBe(ModelEffort.High)
  })

  // Nothing is sent to an always-thinking model, so nothing caps its effort either.
  test('an always-thinking model keeps every level under disableThinking', () => {
    const wire = wireOf(build({ model: 'claude-opus-5-5', disableThinking: true, effort: ModelEffort.Max }), {})
    expect(wire.output_config).toEqual({ effort: 'max' })
    expect(wire.thinking).toBeUndefined()
  })

  // langchain checks its own unsent `thinking: disabled` default against the effort: without the
  // alignment an Opus 5 call at xhigh threw locally before any request left.
  test('Opus 5 and 5.5 at xhigh or max build a request, with no thinking field on it', () => {
    for (const model of ['claude-opus-5', 'claude-opus-5-5']) {
      for (const effort of [ModelEffort.XHigh, ModelEffort.Max]) {
        const base = build({ model, effort })
        expect([model, effort, wireOf(base, {}).output_config]).toEqual([model, effort, { effort }])
        expect(wireOf(base, {}).thinking).toBeUndefined()
        const refined = anthropicPlugin.refine({ base, attempt: 1, rungAttempt: 1, maxOutputCap: 64000 }) as ChatAnthropic
        expect(wireOf(refined, {}).thinking).toBeUndefined()
      }
    }
  })

  // Haiku 5.5: effort on every level, `disabled` only at high or below, no sampling, 512-token cache floor.
  test('Haiku 5.5 sends effort and the disabled switch, never a sampling field', () => {
    const model = 'claude-haiku-5-5'
    const wire = wireOf(build({ model, disableThinking: true, effort: ModelEffort.High }), { model })
    expect(wire.thinking).toEqual({ type: 'disabled' })
    expect(wire.output_config).toEqual({ effort: 'high' })
    expect(anthropicSupportHelper.rejectsSampling(model)).toBe(true)
    expect(anthropicSupportHelper.anthropicSupportOf(model)?.default).toBe(ModelEffort.Medium)
    expect(anthropicSupportHelper.anthropicSupportOf(model)?.cacheMinTokens).toBe(512)
  })

  // Opus 5.6 and Sonnet 5.6: thinking cannot be turned off, so nothing caps the effort and nothing is sent.
  test('the 5.6 models take every level, default to medium and never carry a thinking or sampling field', () => {
    for (const model of ['claude-opus-5-6', 'claude-sonnet-5-6']) {
      const config = { provider: ModelProvider.Anthropic, model, disableThinking: true }
      expect(llmPluginRegistry.effortSupportOf(config)?.levels).toContain(ModelEffort.Max)
      expect([model, llmPluginRegistry.effortSupportOf(config)?.default]).toEqual([model, ModelEffort.Medium])
      expect(anthropicSupportHelper.rejectsSampling(model)).toBe(true)
      expect(anthropicSupportHelper.anthropicSupportOf(model)?.cacheMinTokens).toBe(512)

      const base = build({ model, disableThinking: true, effort: ModelEffort.Medium })
      expect(wireOf(base, { model }).output_config).toEqual({ effort: 'medium' })
      const climbed = anthropicPlugin.refine({ base, attempt: 2, rungAttempt: 2, maxOutputCap: 64000 }) as ChatAnthropic
      expect(wireOf(climbed, { model }).output_config).toEqual({ effort: 'xhigh' })
      for (const wire of [wireOf(base, { model }), wireOf(climbed, { model })]) {
        expect(wire).not.toHaveProperty('temperature')
        expect(wire.thinking).toBeUndefined()
      }
    }
  })

  test('Sonnet 5 is unchanged: disabled, every level', () => {
    const wire = wireOf(build({ model: 'claude-sonnet-5', disableThinking: true, effort: ModelEffort.XHigh }), {})
    expect(wire.thinking).toEqual({ type: 'disabled' })
    expect(wire.output_config).toEqual({ effort: 'xhigh' })
  })
})

describe('@owlmeans/llm — anthropic structured output per family', () => {
  const refusing = ['claude-sonnet-5-6', 'claude-opus-5-6', 'claude-sonnet-5-5', 'claude-opus-5-5', 'claude-fable-5-1', 'claude-mythos-5-1']
  const pinning = ['claude-sonnet-5', 'claude-opus-5', 'claude-fable-5', 'claude-haiku-4-5', 'claude-haiku-5-5', undefined]

  test('a model that refuses a pinned tool is asked with auto and a strict tool', () => {
    for (const model of refusing) {
      const wire = wireOf(build({ model }), { model })
      expect([model, wire.tool_choice]).toEqual([model, { type: 'auto' }])
      expect([model, wire.tools?.[0]?.strict]).toEqual([model, true])
      expect([model, anthropicPlugin.pinsTool?.({ model })]).toEqual([model, false])
      expect(anthropicSupportHelper.rejectsForcedTool(model)).toBe(true)
    }
  })

  test('every other model keeps the pinned tool and no strict flag', () => {
    for (const model of pinning) {
      const wire = wireOf(build({ model }), { model })
      expect([model, wire.tool_choice]).toEqual([model, { type: 'tool', name: 'tally' }])
      expect([model, wire.tools?.[0]?.strict]).toEqual([model, undefined])
      expect([model, anthropicPlugin.pinsTool?.({ model })]).toEqual([model, true])
    }
  })

  test('a schema outside the strict subset goes unstrict rather than earn a 400', () => {
    const loose = { type: 'object', properties: { title: { type: 'string', minLength: 3 } }, required: ['title'] }
    expect(wireOf(build({ model: 'claude-sonnet-5-5' }), { model: 'claude-sonnet-5-5' }, loose).tools?.[0]?.strict)
      .toBeUndefined()
  })
})

describe('@owlmeans/llm — the strict schema subset', () => {
  test('a closed schema of basic types, formats, enums and small minItems is strict', () => {
    expect(schemaUtils.isStrictSchema(TALLY)).toBe(true)
    expect(schemaUtils.isStrictSchema({
      type: 'object',
      properties: {
        at: { type: 'string', format: 'date-time' },
        kind: { type: 'string', enum: ['a', 'b', null] },
        tags: { type: 'array', minItems: 1, items: { type: 'string' } },
        either: { anyOf: [{ type: 'string' }, { type: 'null' }] },
        nested: { type: 'object', properties: { ok: { type: 'boolean' } }, additionalProperties: false },
      },
      required: ['at'],
      additionalProperties: false,
    })).toBe(true)
  })

  test('anything outside it is not', () => {
    const closed = (property: unknown) => ({
      type: 'object', properties: { x: property }, required: ['x'], additionalProperties: false,
    })
    for (const bad of [
      { type: 'object', properties: { x: { type: 'string' } } },
      closed({ type: 'string', minLength: 1 }),
      closed({ type: 'string', pattern: '^a' }),
      closed({ type: 'number', minimum: 0 }),
      closed({ type: 'string', nullable: true }),
      closed({ type: 'string', format: 'phone' }),
      closed({ type: 'array', minItems: 2, items: { type: 'string' } }),
      closed({ enum: [{ a: 1 }] }),
      closed({ $ref: '#/$defs/x' }),
      closed({ type: 'object', properties: {}, additionalProperties: true }),
      'not a schema',
    ]) {
      expect([bad, schemaUtils.isStrictSchema(bad)]).toEqual([bad, false])
    }
  })
})

describe('@owlmeans/llm — anthropic cache minimum per family', () => {
  // About 600 tokens: above the 5 family's 512-token minimum, below Sonnet 5's 1024.
  const prefix = 'x'.repeat(600 * 4)
  const placed = (config: Partial<ModelConfig>): number => {
    const model = build(config)
    const messages = [
      { role: 'user' as const, content: prefix },
      { role: 'user' as const, content: 'the per-call payload' },
    ]
    return anthropicPlugin.patchPrompt!({
      model, config: { ...config }, messages, system: [], budget: 4,
      boundaries: [{ kind: CacheBoundary.Stable, message: 0, ttl: '5m', prefixChars: prefix.length }],
    }).placed
  }

  test('a Sonnet 5.5 prefix of ~600 tokens is marked, a Sonnet 5 one is not', () => {
    expect(placed({ model: 'claude-sonnet-5-5' })).toBe(1)
    expect(placed({ model: 'claude-sonnet-5' })).toBe(0)
    expect(anthropicSupportHelper.anthropicSupportOf('claude-sonnet-5-5')?.cacheMinTokens).toBe(512)
  })

  test('a preset\'s own cacheMinTokens still wins', () => {
    expect(placed({ model: 'claude-sonnet-5-5', cacheMinTokens: 4096 })).toBe(0)
  })
})

/**
 * The model layer against a stand-in for the provider boundary: the rung resolves a plugin that
 * IS the Anthropic plugin's structured-output behaviour, and the "model" records what it was
 * bound with and answers from a script.
 */
describe('@owlmeans/llm — structured output on a model that refuses a pinned tool', () => {
  let seq = 0

  interface Tally { title: string, count: number }
  const schema = { ...TALLY, title: 'tally' } as unknown as JSONSchemaType<Tally>

  const scripted = (model: string, replies: AIMessageChunk[]) => {
    const calls: Array<{ tools: Array<{ function: Record<string, unknown> }>, choice: unknown, last: unknown }> = []
    const provider = `spec-anthropic-${seq++}`
    const fake = {
      getName: () => 'fake-anthropic',
      lc_kwargs: { model },
      metadata: { config: { alias: 'spec', provider, model } },
      bindTools: (tools: Array<{ function: Record<string, unknown> }>, kwargs: { tool_choice: unknown }) => ({
        stream: async (msgs: Array<{ content: unknown }>) => {
          calls.push({ tools, choice: kwargs.tool_choice, last: msgs[msgs.length - 1]?.content })
          const reply = replies.shift()!
          return (async function* () { yield reply })()
        },
      }),
    } as unknown as BaseChatModel
    const plugin: LlmPlugin = {
      ...anthropicPlugin,
      type: provider,
      family: provider,
      owns: candidate => candidate === fake,
      refine: ({ base }) => base,
      patchPrompt: undefined,
      loopCache: undefined,
      cacheDialect: undefined,
      isFatal: undefined,
    }
    llmPluginRegistry.register(plugin)

    return { fake, calls }
  }

  const spectator = { log: async () => undefined } as unknown as LlmSpectator
  const quiet = async <T>(run: () => Promise<T>): Promise<T> => {
    const { level } = logConfig()
    configureLog({ level: 'silent' })
    try {
      return await run()
    } finally {
      configureLog({ level })
    }
  }

  const toolCall = (args: Tally) => new AIMessageChunk({
    content: '', tool_call_chunks: [{ name: 'tally', args: JSON.stringify(args), id: 'call-1', index: 0 }],
  })

  test('a text-only reply is a failed attempt that retries; the tool call is the answer', async () => {
    const { fake, calls } = scripted('claude-sonnet-5-5', [
      new AIMessageChunk({ content: 'There are three hammers on the shelf.' }),
      toolCall({ title: 'hammers', count: 3 }),
    ])
    const llm = makeLlmModel({ model: fake, retries: 3 }, spectator)

    const result = await quiet(() => llm.invoke('Count the hammers.', schema, { action: 'spec' }))

    expect(result).toEqual({ title: 'hammers', count: 3 })
    expect(calls).toHaveLength(2)
    for (const call of calls) {
      expect(call.choice).toEqual({ type: 'auto' })
      expect(call.tools[0]!.function.strict).toBe(true)
      expect(String(call.last)).toContain(toolCallInstruction('tally'))
    }
  })

  test('request() takes the same path', async () => {
    const { fake, calls } = scripted('claude-opus-5-5', [
      new AIMessageChunk({ content: 'Sure — the count is 2.' }),
      toolCall({ title: 'saws', count: 2 }),
    ])
    const llm = makeLlmModel({ model: fake, retries: 3 }, spectator)

    const message = await quiet(() => llm.request('Count the saws.', schema, { action: 'spec' }))

    expect(JSON.parse(`${message.content}`)).toEqual({ title: 'saws', count: 2 })
    expect(calls.map(call => call.choice)).toEqual([{ type: 'auto' }, { type: 'auto' }])
  })

  // HTTP 200, and the provider says the output never matched: a parseable-looking call must not be used.
  test('a completion that failed schema enforcement is discarded and retried', async () => {
    const failed = (args: Tally): AIMessageChunk => new AIMessageChunk({
      content: JSON.stringify(args), additional_kwargs: { stop_reason: 'schema_enforcement_failed' },
      tool_call_chunks: [{ name: 'tally', args: JSON.stringify(args), id: 'call-0', index: 0 }],
    })
    const invoked = scripted('claude-sonnet-5-6', [failed({ title: 'cut', count: 9 }), toolCall({ title: 'nails', count: 4 })])
    expect(await quiet(() => makeLlmModel({ model: invoked.fake, retries: 3 }, spectator)
      .invoke('Count the nails.', schema, { action: 'spec' }))).toEqual({ title: 'nails', count: 4 })
    expect(invoked.calls).toHaveLength(2)

    const requested = scripted('claude-opus-5-6', [failed({ title: 'cut', count: 9 }), toolCall({ title: 'nails', count: 4 })])
    const message = await quiet(() => makeLlmModel({ model: requested.fake, retries: 3 }, spectator)
      .request('Count the nails.', schema, { action: 'spec' }))
    expect(JSON.parse(`${message.content}`)).toEqual({ title: 'nails', count: 4 })
  })

  test('a model that takes the pin gets it, and no instruction', async () => {
    const { fake, calls } = scripted('claude-sonnet-5', [toolCall({ title: 'drills', count: 1 })])
    const llm = makeLlmModel({ model: fake, retries: 3 }, spectator)

    expect(await llm.invoke('Count the drills.', schema, { action: 'spec' })).toEqual({ title: 'drills', count: 1 })
    expect(calls[0]!.choice).toEqual({ type: 'tool', name: 'tally' })
    expect(calls[0]!.tools[0]!.function.strict).toBeUndefined()
    expect(String(calls[0]!.last)).not.toContain(toolCallInstruction('tally'))
  })
})

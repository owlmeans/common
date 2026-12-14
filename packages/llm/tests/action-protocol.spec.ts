import { describe, expect, test } from 'bun:test'
import { tool } from '@langchain/core/tools'
import { Ajv } from 'ajv'
import * as z from 'zod'
import { ActionRejectionKind, actionProtocolHelper } from '../src/index.js'
import type { ActionTool, LlmPlugin } from '../src/index.js'

/** A small catalogue in the neutral form: a batch read, a search, and a finish with no required args. */
const READ: ActionTool = {
  name: 'read',
  description: 'Read files with numbered lines.',
  parameters: {
    type: 'object',
    properties: {
      paths: { type: 'array', items: { type: 'string' }, description: 'Files to read, relative to the root.' },
      from: { type: 'integer', description: 'The first line, 1-based.' },
    },
    required: ['paths'],
    additionalProperties: false,
  },
}
const SEARCH: ActionTool = {
  name: 'search',
  description: 'Search the sources.\nAt most 100 matches.',
  parameters: {
    type: 'object',
    properties: {
      queries: { type: 'array', items: { type: 'string' } },
      mode: { type: 'string', enum: ['text', 'regex'] },
      scope: { type: 'object', properties: { app: { type: 'string' }, depth: { type: ['integer', 'null'] } } },
    },
    required: ['queries'],
  },
}
const FINISH: ActionTool = {
  name: 'finish',
  parameters: { type: 'object', properties: { summary: { type: 'string' } } },
}
const TOOLS = [READ, SEARCH, FINISH]

describe('actionProtocolHelper.schemaOf', () => {
  test('builds the union of { tool: <const>, args: <schema> } with the names as an enum', () => {
    const schema = actionProtocolHelper.schemaOf(TOOLS)

    expect(schema).toEqual({
      type: 'object',
      description: 'Exactly one action: the tool to call and its arguments.',
      properties: { tool: { type: 'string', enum: ['read', 'search', 'finish'] }, args: { type: 'object' } },
      required: ['tool', 'args'],
      anyOf: [
        { type: 'object', properties: { tool: { const: 'read' }, args: READ.parameters }, required: ['tool', 'args'] },
        { type: 'object', properties: { tool: { const: 'search' }, args: SEARCH.parameters }, required: ['tool', 'args'] },
        { type: 'object', properties: { tool: { const: 'finish' }, args: FINISH.parameters }, required: ['tool', 'args'] },
      ],
    })
  })

  test('validates exactly the actions it describes', () => {
    const validate = new Ajv({ strict: false }).compile(actionProtocolHelper.schemaOf(TOOLS))

    expect(validate({ tool: 'read', args: { paths: ['a.ts', 'b.ts'] } })).toBe(true)
    expect(validate({ tool: 'finish', args: {} })).toBe(true)
    expect(validate({ tool: 'read', args: { from: 3 } })).toBe(false)
    expect(validate({ tool: 'write', args: {} })).toBe(false)
    expect(validate([{ tool: 'read', args: { paths: [] } }])).toBe(false)
  })

  test('accepts the shapes a model binds: function-wrapped, a structured tool with zod or JSON schema', () => {
    const zodTool = tool(async () => '', {
      name: 'patch',
      description: 'Patch several files.',
      schema: z.object({ files: z.array(z.object({ path: z.string(), content: z.string() })), dryRun: z.boolean().optional() }),
    })
    const jsonTool = tool(async () => '', { name: 'note', description: 'Keep a note.', schema: FINISH.parameters })
    const wrapped = { type: 'function', function: { name: 'check', parameters: { type: 'object', properties: {} } } }

    const catalogue = actionProtocolHelper.toolsOf([zodTool, jsonTool, wrapped, READ, { ...READ, description: 'shadowed' }])

    expect(catalogue.map(each => each.name)).toEqual(['patch', 'note', 'check', 'read'])
    expect(catalogue[3]!.description).toBe(READ.description)
    const patch = catalogue[0]!.parameters
    expect(patch['$schema']).toBeUndefined()
    expect(patch['required']).toEqual(['files'])
    expect((patch['properties'] as Record<string, { type: string }>)['files']!.type).toBe('array')
    expect(catalogue[1]!.parameters).toEqual(FINISH.parameters)
    expect(catalogue[2]).toEqual({ name: 'check', parameters: { type: 'object', properties: {} } })
    // The same input objects normalize to the same objects: a round reads them again for free.
    expect(actionProtocolHelper.toolsOf([zodTool])[0]).toBe(catalogue[0]!)
  })
})

describe('actionProtocolHelper.render', () => {
  test('writes a compact, deterministic catalogue', () => {
    const text = actionProtocolHelper.render(TOOLS)

    expect(text).toBe([
      'Tools:',
      '- read: Read files with numbered lines.',
      '  args: { paths: string[], from?: integer }',
      '  - paths: Files to read, relative to the root.',
      '  - from: The first line, 1-based.',
      '- search: Search the sources.',
      '  At most 100 matches.',
      '  args: { queries: string[], mode?: "text" | "regex", scope?: { app?: string, depth?: integer | null } }',
      '- finish',
      '  args: { summary?: string }',
    ].join('\n'))
    expect(actionProtocolHelper.render(TOOLS)).toBe(text)
  })
})

describe('actionProtocolHelper.read', () => {
  test('reads one action as one tool call, a batch inside its args', () => {
    const reading = actionProtocolHelper.read('{"tool":"read","args":{"paths":["src/a.ts","src/b.ts","src/c.ts"]}}', TOOLS)

    expect(reading).toEqual({
      ok: true,
      calls: [{ name: 'read', args: { paths: ['src/a.ts', 'src/b.ts', 'src/c.ts'] }, type: 'tool_call' }],
    })
  })

  test('takes a value already parsed, a fenced reply, string args and args the schema coerces', () => {
    expect(actionProtocolHelper.read({ tool: 'finish', args: { summary: 'done' } }, TOOLS))
      .toEqual({ ok: true, calls: [{ name: 'finish', args: { summary: 'done' }, type: 'tool_call' }] })
    expect(actionProtocolHelper.read('Reading now.\n```json\n{"tool":"read","args":{"paths":["a.ts"]}}\n```', TOOLS))
      .toEqual({ ok: true, calls: [{ name: 'read', args: { paths: ['a.ts'] }, type: 'tool_call' }] })
    expect(actionProtocolHelper.read({ tool: 'read', args: '{"paths":["a.ts"],"from":2}' }, TOOLS))
      .toEqual({ ok: true, calls: [{ name: 'read', args: { paths: ['a.ts'], from: 2 }, type: 'tool_call' }] })
    expect(actionProtocolHelper.read({ tool: 'read', args: { paths: '["a.ts"]', from: '7' } }, TOOLS))
      .toEqual({ ok: true, calls: [{ name: 'read', args: { paths: ['a.ts'], from: 7 }, type: 'tool_call' }] })
  })

  test('an absent args is {} — unless the arguments were put beside the tool name', () => {
    expect(actionProtocolHelper.read({ tool: 'finish' }, TOOLS))
      .toEqual({ ok: true, calls: [{ name: 'finish', args: {}, type: 'tool_call' }] })

    const beside = actionProtocolHelper.read({ tool: 'finish', summary: 'done' }, TOOLS)
    expect(beside.ok).toBe(false)
    expect(!beside.ok && beside.rejection.kind).toBe(ActionRejectionKind.Shape)
    expect(!beside.ok && beside.rejection.reason).toContain('inside "args"')
  })

  test('refuses prose and an empty reply', () => {
    for (const reply of ['I will read the file first.', '', '   ', undefined, null]) {
      const reading = actionProtocolHelper.read(reply, TOOLS)
      expect(reading.ok).toBe(false)
      expect(!reading.ok && reading.rejection.kind).toBe(ActionRejectionKind.Prose)
      expect(!reading.ok && reading.rejection.reason).toContain('{"tool": "<name>", "args": {…}}')
    }
  })

  test('refuses an unknown tool, naming the available ones', () => {
    const reading = actionProtocolHelper.read('{"tool":"write","args":{"path":"a.ts"}}', TOOLS)

    expect(reading).toEqual({
      ok: false,
      rejection: {
        kind: ActionRejectionKind.UnknownTool,
        reason: 'Unknown tool "write". Available tools: read, search, finish.',
        tool: 'write',
      },
    })
  })

  test('refuses args that do not match the tool\'s schema, listing every error', () => {
    const reading = actionProtocolHelper.read({ tool: 'read', args: { from: 'first', extra: true } }, TOOLS)

    expect(reading.ok).toBe(false)
    if (reading.ok) return
    expect(reading.rejection.kind).toBe(ActionRejectionKind.InvalidArgs)
    expect(reading.rejection.tool).toBe('read')
    expect(reading.rejection.errors).toEqual([
      "/ must have required property 'paths'",
      '/ must NOT have additional properties (extra)',
      '/from must be integer',
    ])
    expect(reading.rejection.reason).toBe(`The arguments of "read" do not match its schema: ${reading.rejection.errors!.join('; ')}.`)
  })

  test('refuses what is JSON but not one { tool, args } object', () => {
    const cases: unknown[] = [
      '[{"tool":"read","args":{"paths":["a.ts"]}},{"tool":"finish","args":{}}]',
      '42',
      { args: { paths: ['a.ts'] } },
      { tool: '', args: {} },
      { tool: 'read', args: ['a.ts'] },
      { tool: 'read', args: 'not json' },
    ]
    for (const reply of cases) {
      const reading = actionProtocolHelper.read(reply, TOOLS)
      expect(reading.ok).toBe(false)
      expect(!reading.ok && reading.rejection.kind).toBe(ActionRejectionKind.Shape)
    }
    const list = actionProtocolHelper.read(cases[0], TOOLS)
    expect(!list.ok && list.rejection.reason).toContain('batch inside its args')
  })
})

describe('actionProtocolHelper.protocolOf', () => {
  test('native unless the plugin asks otherwise, under the config it is given', () => {
    const asking: Pick<LlmPlugin, 'toolProtocol'> = {
      toolProtocol: config => config.toolProtocol ?? 'native',
    }

    expect(actionProtocolHelper.protocolOf(undefined)).toBe('native')
    expect(actionProtocolHelper.protocolOf({})).toBe('native')
    expect(actionProtocolHelper.protocolOf(asking, {})).toBe('native')
    expect(actionProtocolHelper.protocolOf(asking, { toolProtocol: 'action' })).toBe('action')
  })
})

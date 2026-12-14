import { createHash } from 'node:crypto'
import { FAKE_MODEL_ID, FAKE_MODEL_SUMMARY_TEXT } from './consts.js'
import type { FakeModelMessage } from './types.js'
import type { ModelAnswer, ModelFormat, ModelRefused, ModelRequest, ModelTool, ModelWireHelper } from './types.local.js'

export const createModelWireHelper = (): ModelWireHelper => {
  const isRecord = (value: unknown): value is Record<string, unknown> =>
    value != null && typeof value === 'object' && !Array.isArray(value)

  const textOf = (content: unknown): string => {
    if (typeof content === 'string') return content
    if (!Array.isArray(content)) return ''

    return content.map(part => typeof part === 'string'
      ? part
      : isRecord(part) && typeof part.text === 'string' ? part.text : '')
      .filter(text => text !== '')
      .join('\n')
  }

  const messageOf = (raw: unknown): FakeModelMessage => {
    const message = isRecord(raw) ? raw : {}
    const calls = Array.isArray(message.tool_calls)
      ? message.tool_calls
        .map(call => isRecord(call) && isRecord(call.function) && typeof call.function.name === 'string' ? call.function.name : null)
        .filter((name): name is string => name != null)
      : []

    return {
      role: typeof message.role === 'string' ? message.role : '',
      text: textOf(message.content),
      ...(calls.length > 0 ? { toolCalls: calls } : {}),
      ...(typeof message.tool_call_id === 'string' ? { toolCallId: message.tool_call_id } : {}),
    }
  }

  const toolsOf = (raw: unknown): ModelTool[] => Array.isArray(raw)
    ? raw
      .map((tool): ModelTool | null => isRecord(tool) && isRecord(tool.function) && typeof tool.function.name === 'string'
        ? {
            name: tool.function.name,
            ...(isRecord(tool.function.parameters) ? { parameters: tool.function.parameters } : {}),
          }
        : null)
      .filter((tool): tool is ModelTool => tool != null)
    : []

  const formatOf = (raw: unknown): ModelFormat | undefined => {
    if (!isRecord(raw)) return undefined
    if (raw.type === 'json_object') return { kind: 'json' }
    if (raw.type !== 'json_schema' || !isRecord(raw.json_schema)) return undefined
    const spec = raw.json_schema

    return {
      kind: 'json-schema',
      ...(typeof spec.name === 'string' ? { name: spec.name } : {}),
      ...(isRecord(spec.schema) ? { schema: spec.schema } : {}),
    }
  }

  const malformed = (message: string): ModelRefused =>
    ({ refusal: 'malformed', status: 400, message: `fake model: ${message}`, type: 'invalid_request_error' })

  const parse: ModelWireHelper['parse'] = raw => {
    let body: unknown
    try {
      body = JSON.parse(raw)
    } catch {
      return malformed('the request body is not JSON')
    }
    if (!isRecord(body) || !Array.isArray(body.messages)) return malformed('the request carries no messages')
    const messages = body.messages.map(messageOf)
    const choice = body.tool_choice
    const forced = isRecord(choice) && isRecord(choice.function) && typeof choice.function.name === 'string'
      ? choice.function.name
      : undefined
    const toolChoice = typeof choice === 'string' ? choice : forced
    const format = formatOf(body.response_format)

    return {
      ...(typeof body.model === 'string' ? { model: body.model } : {}),
      stream: body.stream === true,
      usage: isRecord(body.stream_options) && body.stream_options.include_usage === true,
      messages,
      text: messages.map(message => message.text).filter(text => text !== '').join('\n'),
      tools: toolsOf(body.tools),
      ...(toolChoice != null ? { toolChoice } : {}),
      ...(forced != null ? { forced } : {}),
      ...(format != null ? { format } : {}),
      fingerprint: createHash('sha256').update(raw).digest('hex').slice(0, 24),
    }
  }

  const schemaOf: ModelWireHelper['schemaOf'] = request =>
    (request.format?.kind === 'json-schema' ? request.format.name : undefined) ?? request.forced

  const summary: ModelWireHelper['summary'] = request => {
    const asked = [...request.messages].reverse().find(message => message.role === 'user' && message.text !== '')
      ?? [...request.messages].reverse().find(message => message.text !== '')
    const text = (asked?.text ?? '').replace(/\s+/g, ' ').trim()
    const clipped = text.length > FAKE_MODEL_SUMMARY_TEXT ? `${text.slice(0, FAKE_MODEL_SUMMARY_TEXT)}…` : text

    return [
      `schema=${schemaOf(request) ?? '-'}`,
      `tools=[${request.tools.map(tool => tool.name).join(',')}]`,
      `choice=${request.toolChoice ?? '-'}`,
      `asked="${clipped}"`,
    ].join(' ')
  }

  const tokens = (text: string): number => Math.max(1, Math.ceil(text.length / 4))

  const usageOf = (request: ModelRequest, answer: ModelAnswer): object => {
    const prompt = tokens(request.text)
    const completion = tokens((answer.content ?? '') + answer.toolCalls.map(call => call.arguments).join(''))

    return { prompt_tokens: prompt, completion_tokens: completion, total_tokens: prompt + completion }
  }

  const finishOf = (answer: ModelAnswer): string => answer.toolCalls.length > 0 ? 'tool_calls' : 'stop'

  const completion: ModelWireHelper['completion'] = (request, answer, id) => ({
    id,
    object: 'chat.completion',
    created: Math.floor(Date.now() / 1000),
    model: request.model ?? FAKE_MODEL_ID,
    choices: [{
      index: 0,
      message: {
        role: 'assistant',
        content: answer.content,
        refusal: null,
        ...(answer.toolCalls.length > 0
          ? {
              tool_calls: answer.toolCalls.map(call => ({
                id: call.id, type: 'function', function: { name: call.name, arguments: call.arguments },
              })),
            }
          : {}),
      },
      logprobs: null,
      finish_reason: finishOf(answer),
    }],
    usage: usageOf(request, answer),
  })

  const stream: ModelWireHelper['stream'] = (request, answer, id) => {
    const base = { id, object: 'chat.completion.chunk', created: Math.floor(Date.now() / 1000), model: request.model ?? FAKE_MODEL_ID }
    const delta = {
      role: 'assistant',
      ...(answer.content != null ? { content: answer.content } : {}),
      ...(answer.toolCalls.length > 0
        ? {
            tool_calls: answer.toolCalls.map((call, index) => ({
              index, id: call.id, type: 'function', function: { name: call.name, arguments: call.arguments },
            })),
          }
        : {}),
    }
    const chunks: object[] = [
      { ...base, choices: [{ index: 0, delta, logprobs: null, finish_reason: null }] },
      { ...base, choices: [{ index: 0, delta: {}, logprobs: null, finish_reason: finishOf(answer) }] },
      ...(request.usage ? [{ ...base, choices: [], usage: usageOf(request, answer) }] : []),
    ]

    return chunks.map(chunk => `data: ${JSON.stringify(chunk)}\n\n`).join('') + 'data: [DONE]\n\n'
  }

  const error: ModelWireHelper['error'] = refused =>
    ({ error: { message: refused.message, type: refused.type, code: refused.refusal, param: null } })

  return { parse, schemaOf, summary, completion, stream, error }
}

import type { FakeModelReply, FakeModelToolCall, FakeModelToolReply } from './types.js'
import type {
  ModelAnswer, ModelAnswerHelper, ModelRefused, ModelRequest, ModelScriptMatch, SchemaCheckHelper,
} from './types.local.js'

/** Answers built with `schemas` checking every structured value and tool argument. */
export const makeModelAnswerHelper = (schemas: SchemaCheckHelper): ModelAnswerHelper => {
  const isToolReply = (reply: FakeModelReply): reply is FakeModelToolReply =>
    typeof reply === 'object' && Array.isArray((reply as { toolCalls?: unknown }).toolCalls)
    && Object.keys(reply).every(key => key === 'toolCalls' || key === 'content')

  const parseObject = (text: string): object | null => {
    try {
      const value: unknown = JSON.parse(text)

      return value != null && typeof value === 'object' ? value : null
    } catch {
      return null
    }
  }

  const answer: ModelAnswerHelper['answer'] = (request: ModelRequest, match: ModelScriptMatch, callIndex: number) => {
    const { entry } = match
    const checked = entry.check !== false
    const declared = (name: string) => request.tools.find(tool => tool.name === name)
    const names = request.tools.map(tool => tool.name).join(', ') || 'none'
    const refuse = (message: string): ModelRefused =>
      ({ refusal: 'schema', status: 500, message: `fake model: ${message}`, type: 'fake_model_schema_mismatch' })
    const fits = (schema: object | undefined, value: unknown): string | null =>
      checked && schema != null ? schemas.check(schema, value) : null

    const calls = (list: FakeModelToolCall[], content?: string): ModelAnswer | ModelRefused => {
      const toolCalls: ModelAnswer['toolCalls'] = []
      for (const [at, call] of list.entries()) {
        if (call == null || typeof call.name !== 'string') return refuse(`tool call ${at} of entry ${match.index} has no name`)
        const tool = declared(call.name)
        if (tool == null && checked) {
          return refuse(`scripted tool call "${call.name}" names a tool the call does not declare (${names})`)
        }
        const args = call.args ?? {}
        const error = fits(tool?.parameters, args)
        if (error != null) return refuse(`scripted arguments of tool "${call.name}" do not match its parameters: ${error}`)
        toolCalls.push({ id: call.id ?? `call_${callIndex}_${at}`, name: call.name, arguments: JSON.stringify(args) })
      }

      return { content: content ?? null, toolCalls }
    }

    const structured = (value: object): ModelAnswer | ModelRefused => {
      if (request.format?.kind === 'json-schema') {
        const error = fits(request.format.schema, value)
        if (error != null) {
          return refuse(`scripted reply does not match the requested schema "${request.format.name ?? '-'}": ${error}`)
        }

        return { content: JSON.stringify(value), toolCalls: [] }
      }
      const named = entry.when?.schema != null && declared(entry.when.schema) != null ? entry.when.schema : undefined
      const target = request.forced
        ?? named
        ?? (request.toolChoice === 'required' && request.tools.length === 1 ? request.tools[0]!.name : undefined)
      if (target == null) {
        if (request.toolChoice === 'required') {
          return refuse(`an object reply to a call that requires one of several tools (${names}) needs when.schema`)
        }

        return { content: JSON.stringify(value), toolCalls: [] }
      }
      const tool = declared(target)
      if (tool == null) return refuse(`structured reply for "${target}", which the call does not declare (${names})`)
      const error = fits(tool.parameters, value)
      if (error != null) return refuse(`scripted reply does not match the requested schema "${target}": ${error}`)

      return { content: null, toolCalls: [{ id: `call_${callIndex}_0`, name: target, arguments: JSON.stringify(value) }] }
    }

    const reply = entry.reply
    if (typeof reply === 'string') {
      if (request.format?.kind === 'json-schema' || request.forced != null) {
        const value = parseObject(reply)
        if (value != null) return structured(value)
        if (request.format?.kind === 'json-schema') {
          return refuse('a text reply to a call that asks for JSON-schema output is not a JSON object')
        }
      }

      return { content: reply, toolCalls: [] }
    }
    if (isToolReply(reply)) return calls(reply.toolCalls, reply.content)

    return structured(reply)
  }

  return { answer }
}

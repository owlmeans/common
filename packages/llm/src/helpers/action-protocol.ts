import type { ToolCall } from '@langchain/core/messages'
import { toJsonSchema, type JSONSchema } from '@langchain/core/utils/json_schema'
import { Ajv, type ErrorObject, type ValidateFunction } from 'ajv'
import { logger } from '@owlmeans/log'
import {
  ACTION_ARGS_KEY, ACTION_CATALOGUE_HEADER, ACTION_MAX_ERRORS, ACTION_RENDER_DEPTH, ACTION_REPLY_FORMAT,
  ACTION_SCHEMA_DESCRIPTION, ACTION_TOOL_KEY, ActionRejectionKind, DEFAULT_TOOL_PROTOCOL,
} from './action-protocol/consts.js'
import type {
  ActionFunctionTool, ActionProtocolHelper, ActionReading, ActionRejection, ActionSchemaTool, ActionTool,
  ActionToolInput,
} from './action-protocol/types.js'
import { jsonHelper } from './json.js'

const log = logger('llm')

export const createActionProtocolHelper = (): ActionProtocolHelper => {
  const ajv = new Ajv({ strict: false, allErrors: true })
  // Per input object: the same bound tools are read round after round, so each is normalized and
  // compiled once. `null` remembers a tool or schema that cannot be used.
  const normalized = new WeakMap<object, ActionTool | null>()
  const validators = new WeakMap<object, ValidateFunction | null>()

  const isObject = (value: unknown): value is Record<string, unknown> =>
    value != null && typeof value === 'object' && !Array.isArray(value)

  /** A tool's argument schema as plain JSON schema: zod converted, `$schema` dropped (it names a dialect, not a shape). */
  const argsSchemaOf = (schema: unknown): Record<string, unknown> => {
    const converted: unknown = isObject(schema) ? toJsonSchema(schema as JSONSchema) : undefined
    if (!isObject(converted)) {
      return { type: 'object', properties: {} }
    }
    const { $schema: _dialect, ...shape } = converted

    return shape
  }

  const toolOf = (input: ActionToolInput): ActionTool | null => {
    if (!isObject(input)) return null
    const known = normalized.get(input)
    if (known !== undefined) return known

    const wrapped = (input as Partial<ActionFunctionTool>).function
    const source = isObject(wrapped) ? wrapped : input as Partial<ActionTool & ActionSchemaTool>
    const name = source.name
    const description = typeof source.description === 'string' && source.description.trim() !== ''
      ? source.description
      : undefined
    const tool: ActionTool | null = typeof name === 'string' && name !== ''
      ? {
        name,
        ...(description != null ? { description } : {}),
        parameters: argsSchemaOf((source as Partial<ActionTool>).parameters ?? (source as Partial<ActionSchemaTool>).schema),
      }
      : null
    normalized.set(input, tool)

    return tool
  }

  const toolsOf: ActionProtocolHelper['toolsOf'] = tools => {
    const catalogue: ActionTool[] = []
    for (const input of tools) {
      const tool = toolOf(input)
      if (tool != null && !catalogue.some(each => each.name === tool.name)) {
        catalogue.push(tool)
      }
    }

    return catalogue
  }

  const schemaOf: ActionProtocolHelper['schemaOf'] = tools => {
    const catalogue = toolsOf(tools)
    const names = catalogue.map(tool => tool.name)

    return {
      type: 'object',
      description: ACTION_SCHEMA_DESCRIPTION,
      properties: {
        [ACTION_TOOL_KEY]: { type: 'string', ...(names.length > 0 ? { enum: names } : {}) },
        [ACTION_ARGS_KEY]: { type: 'object' },
      },
      required: [ACTION_TOOL_KEY, ACTION_ARGS_KEY],
      ...(catalogue.length > 0
        ? {
          anyOf: catalogue.map(tool => ({
            type: 'object',
            properties: { [ACTION_TOOL_KEY]: { const: tool.name }, [ACTION_ARGS_KEY]: tool.parameters },
            required: [ACTION_TOOL_KEY, ACTION_ARGS_KEY],
          })),
        }
        : {}),
    }
  }

  /** A schema as a one-line type: `{ paths: string[], from?: integer }`. Anything unreadable is `any`. */
  const typeText = (schema: unknown, depth: number): string => {
    if (!isObject(schema)) return 'any'
    if ('const' in schema) return JSON.stringify(schema.const)
    if (Array.isArray(schema.enum) && schema.enum.length > 0) {
      return schema.enum.map(value => JSON.stringify(value)).join(' | ')
    }
    const union = schema.anyOf ?? schema.oneOf
    if (Array.isArray(union) && union.length > 0) {
      return union.map(each => typeText(each, depth)).join(' | ')
    }
    const type = schema.type
    if (Array.isArray(type) && type.length > 0) {
      return type.map(each => typeText({ ...schema, type: each }, depth)).join(' | ')
    }
    switch (type) {
      case 'array': {
        const item = typeText(schema.items, depth)
        return `${item.includes(' | ') ? `(${item})` : item}[]`
      }
      case 'string':
      case 'number':
      case 'integer':
      case 'boolean':
      case 'null':
        return type
      case 'object':
        return objectText(schema, depth)
      default:
        return isObject(schema.properties) ? objectText(schema, depth) : 'any'
    }
  }

  const objectText = (schema: Record<string, unknown>, depth: number): string => {
    const properties = isObject(schema.properties) ? schema.properties : {}
    const keys = Object.keys(properties)
    if (keys.length === 0 || depth >= ACTION_RENDER_DEPTH) return 'object'
    const required = new Set(Array.isArray(schema.required) ? schema.required : [])

    return `{ ${keys.map(key => `${key}${required.has(key) ? '' : '?'}: ${typeText(properties[key], depth + 1)}`).join(', ')} }`
  }

  const render: ActionProtocolHelper['render'] = tools => {
    const lines = [ACTION_CATALOGUE_HEADER]
    for (const tool of toolsOf(tools)) {
      const description = tool.description?.trim().split('\n').join('\n  ')
      lines.push(`- ${tool.name}${description != null ? `: ${description}` : ''}`)
      lines.push(`  args: ${typeText(tool.parameters, 0)}`)
      const properties = isObject(tool.parameters.properties) ? tool.parameters.properties : {}
      for (const [key, property] of Object.entries(properties)) {
        const text = isObject(property) && typeof property.description === 'string'
          ? property.description.trim().replace(/\s+/g, ' ')
          : ''
        if (text !== '') lines.push(`  - ${key}: ${text}`)
      }
    }

    return lines.join('\n')
  }

  const validatorOf = (tool: ActionTool): ValidateFunction | null => {
    const known = validators.get(tool.parameters)
    if (known !== undefined) return known
    let validate: ValidateFunction | null = null
    try {
      validate = ajv.compile(tool.parameters)
    } catch (e) {
      // A schema Ajv cannot compile is the tool author's defect, not the performer's: its calls are
      // read unchecked rather than refused forever.
      log.warn('Action tool schema does not compile; its arguments are not validated', {
        tool: tool.name, error: (e as Error).message,
      })
    }
    validators.set(tool.parameters, validate)

    return validate
  }

  const errorText = (error: ErrorObject): string => {
    const params = error.params as { additionalProperty?: string, allowedValues?: unknown[] }
    const detail = params.additionalProperty != null
      ? ` (${params.additionalProperty})`
      : Array.isArray(params.allowedValues) ? ` (${params.allowedValues.map(value => JSON.stringify(value)).join(', ')})` : ''

    return `${error.instancePath === '' ? '/' : error.instancePath} ${error.message ?? 'is invalid'}${detail}`
  }

  const refuse = (kind: ActionRejectionKind, reason: string, extra: Partial<ActionRejection> = {}): ActionReading =>
    ({ ok: false, rejection: { kind, reason, ...extra } })

  const kindOf = (value: unknown): string =>
    Array.isArray(value) ? 'a list' : value === null ? 'null' : `a ${typeof value}`

  const read: ActionProtocolHelper['read'] = (reply, tools) => {
    let value: unknown = reply
    if (typeof reply === 'string') {
      if (reply.trim() === '') {
        return refuse(ActionRejectionKind.Prose, `The reply is empty. ${ACTION_REPLY_FORMAT}`)
      }
      value = jsonHelper.parseJsonContent(reply)
      if (value == null) {
        return refuse(ActionRejectionKind.Prose, `The reply is text, not a JSON object. ${ACTION_REPLY_FORMAT}`)
      }
    } else if (value == null) {
      return refuse(ActionRejectionKind.Prose, `The reply is empty. ${ACTION_REPLY_FORMAT}`)
    }

    if (Array.isArray(value)) {
      return refuse(ActionRejectionKind.Shape,
        `The reply is a list. Send one action per reply and batch inside its args (a list argument such as read.paths). ${ACTION_REPLY_FORMAT}`)
    }
    if (!isObject(value)) {
      return refuse(ActionRejectionKind.Shape, `The reply is ${kindOf(value)}, not an object. ${ACTION_REPLY_FORMAT}`)
    }
    const name = value[ACTION_TOOL_KEY]
    if (typeof name !== 'string' || name.trim() === '') {
      return refuse(ActionRejectionKind.Shape, `The reply names no tool in "${ACTION_TOOL_KEY}". ${ACTION_REPLY_FORMAT}`)
    }

    const catalogue = toolsOf(tools)
    const tool = catalogue.find(each => each.name === name)
    if (tool == null) {
      const names = catalogue.map(each => each.name).join(', ')
      return refuse(ActionRejectionKind.UnknownTool,
        `Unknown tool "${name}". ${names !== '' ? `Available tools: ${names}.` : 'No tool is available.'}`, { tool: name })
    }

    let args: unknown = value[ACTION_ARGS_KEY]
    if (args === undefined) {
      const stray = Object.keys(value).filter(key => key !== ACTION_TOOL_KEY)
      if (stray.length > 0) {
        return refuse(ActionRejectionKind.Shape,
          `The arguments of "${name}" go inside "${ACTION_ARGS_KEY}", not beside "${ACTION_TOOL_KEY}" (${stray.join(', ')}). ${ACTION_REPLY_FORMAT}`,
          { tool: name })
      }
      args = {}
    } else if (typeof args === 'string') {
      args = jsonHelper.parseArguments(args)
    }
    if (!isObject(args)) {
      return refuse(ActionRejectionKind.Shape,
        `The "${ACTION_ARGS_KEY}" of "${name}" must be a JSON object. ${ACTION_REPLY_FORMAT}`, { tool: name })
    }

    const coerced = jsonHelper.coerceToSchema(args, tool.parameters) as Record<string, unknown>
    const validate = validatorOf(tool)
    if (validate != null && !validate(coerced)) {
      const errors = (validate.errors ?? []).slice(0, ACTION_MAX_ERRORS).map(errorText)
      return refuse(ActionRejectionKind.InvalidArgs,
        `The arguments of "${name}" do not match its schema: ${errors.join('; ')}.`, { tool: name, errors })
    }

    const call: ToolCall = { name, args: coerced, type: 'tool_call' }

    return { ok: true, calls: [call] }
  }

  const protocolOf: ActionProtocolHelper['protocolOf'] = (plugin, config = {}) =>
    plugin?.toolProtocol?.(config) ?? DEFAULT_TOOL_PROTOCOL

  return { toolsOf, schemaOf, render, read, protocolOf }
}

export const actionProtocolHelper = createActionProtocolHelper()

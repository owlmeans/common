import { FakeModelScriptError } from '../errors.js'
import type { FakeModelScriptEntry, FakeModelWhen } from './types.js'
import type { ModelRequest, ModelScript, ModelScriptSlot, ModelWireHelper } from './types.local.js'

/** The script of one fake model; `wire` names a request's structured output. */
export const makeModelScript = (wire: ModelWireHelper): ModelScript => {
  let slots: ModelScriptSlot[] = []
  let added = 0

  const validate = (entry: FakeModelScriptEntry, at: number): void => {
    if (entry == null || typeof entry !== 'object') throw new FakeModelScriptError(`entry ${at} is not an object`)
    if (!('reply' in entry) || entry.reply == null || (typeof entry.reply !== 'string' && typeof entry.reply !== 'object')) {
      throw new FakeModelScriptError(`entry ${at} needs a reply: text, { toolCalls } or an object`)
    }
    if (entry.times != null && !(entry.times === Infinity || (Number.isInteger(entry.times) && entry.times > 0))) {
      throw new FakeModelScriptError(`entry ${at}: times must be a positive integer or Infinity`)
    }
    const when: FakeModelWhen | undefined = entry.when
    if (when == null) return
    if (typeof when !== 'object') throw new FakeModelScriptError(`entry ${at}: when must be an object`)
    if (when.schema != null && typeof when.schema !== 'string') throw new FakeModelScriptError(`entry ${at}: when.schema must be a name`)
    if (when.tool != null && typeof when.tool !== 'string') throw new FakeModelScriptError(`entry ${at}: when.tool must be a name`)
    const contains = when.contains
    if (contains != null && typeof contains !== 'string'
      && !(Array.isArray(contains) && contains.every(piece => typeof piece === 'string'))) {
      throw new FakeModelScriptError(`entry ${at}: when.contains must be text or a list of text`)
    }
    const reply = entry.reply as { toolCalls?: unknown }
    if (typeof reply === 'object' && 'toolCalls' in reply && !Array.isArray(reply.toolCalls)) {
      throw new FakeModelScriptError(`entry ${at}: toolCalls must be a list`)
    }
  }

  const add: ModelScript['add'] = entries => {
    if (!Array.isArray(entries)) throw new FakeModelScriptError('a script is a list of entries')
    entries.forEach((entry, at) => validate(entry, at))
    slots.push(...entries.map(entry => ({ entry, index: added++, left: entry.times ?? 1 })))
  }

  /** The text pieces an entry asks for. */
  const piecesOf = (when?: FakeModelWhen): number =>
    when?.contains == null ? 0 : typeof when.contains === 'string' ? 1 : when.contains.length

  /** How many kinds of condition an entry names — schema, tool, text; more is more specific. */
  const conditionsOf = (when?: FakeModelWhen): number =>
    (when?.schema != null ? 1 : 0) + (when?.tool != null ? 1 : 0) + (when?.contains != null ? 1 : 0)

  /** Among as many conditions: 0 for a structured-output condition, then 1 for a tool, 2 for text, 3 for none. */
  const rank = (when?: FakeModelWhen): number =>
    when?.schema != null ? 0 : when?.tool != null ? 1 : when?.contains != null ? 2 : 3

  /**
   * The more specific entry first: more kinds of condition, then the stronger kind, then more text
   * pieces; the earlier entry among equals.
   */
  const precedence = (a: ModelScriptSlot, b: ModelScriptSlot): number =>
    conditionsOf(b.entry.when) - conditionsOf(a.entry.when)
    || rank(a.entry.when) - rank(b.entry.when)
    || piecesOf(b.entry.when) - piecesOf(a.entry.when)
    || a.index - b.index

  const holds = (when: FakeModelWhen | undefined, request: ModelRequest): boolean => {
    if (when == null) return true
    const tools = request.tools.map(tool => tool.name)
    if (when.schema != null) {
      const asked = wire.schemaOf(request)
      if (asked !== when.schema && !(request.toolChoice === 'required' && tools.includes(when.schema))) return false
    }
    if (when.tool != null && !tools.includes(when.tool)) return false
    if (when.contains != null) {
      const pieces = typeof when.contains === 'string' ? [when.contains] : when.contains
      if (!pieces.every(piece => request.text.includes(piece))) return false
    }

    return true
  }

  const match: ModelScript['match'] = request => {
    const slot = slots
      .filter(candidate => candidate.left > 0 && holds(candidate.entry.when, request))
      .sort(precedence)[0]
    if (slot == null) return null
    slot.left -= 1

    return { entry: slot.entry, index: slot.index }
  }

  const reset: ModelScript['reset'] = opts => {
    slots = opts?.test === true ? slots.filter(slot => slot.entry.keep === true) : []
    if (opts?.test !== true) added = 0
  }

  return { add, match, reset }
}

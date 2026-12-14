import type { ToolProtocol } from '../../types.js'

/** Why an action reply was refused (`ActionRejection.kind`). */
export enum ActionRejectionKind {
  /** The reply carries no JSON value at all: text instead of an action, or nothing. */
  Prose = 'prose',
  /** JSON, but not ONE object `{ tool, args }`: a list, a scalar, no tool name, `args` not an object. */
  Shape = 'shape',
  /** The reply names a tool the catalogue does not have. */
  UnknownTool = 'unknown-tool',
  /** The arguments do not match the named tool's schema. */
  InvalidArgs = 'invalid-args',
}

/** The protocol of a plugin without a `toolProtocol` hook: the provider's own tool calling. */
export const DEFAULT_TOOL_PROTOCOL: ToolProtocol = 'native'

/** The key of an action reply that names the tool. */
export const ACTION_TOOL_KEY = 'tool'

/** The key of an action reply that carries the tool's arguments. */
export const ACTION_ARGS_KEY = 'args'

/** At most this many argument errors are listed in one rejection. */
export const ACTION_MAX_ERRORS = 8

/** Nesting depth below which `render` writes an object argument as plain `object`. */
export const ACTION_RENDER_DEPTH = 3

/** The first line of a rendered catalogue. */
export const ACTION_CATALOGUE_HEADER = 'Tools:'

/** The description of the union schema `schemaOf` builds. */
export const ACTION_SCHEMA_DESCRIPTION = 'Exactly one action: the tool to call and its arguments.'

/** What every shape and prose rejection asks for instead. */
export const ACTION_REPLY_FORMAT = 'Reply with exactly one JSON object {"tool": "<name>", "args": {…}}.'

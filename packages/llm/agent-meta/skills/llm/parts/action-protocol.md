---
name: action-protocol
description: The action protocol — tool calls for a performer that answers structured JSON but binds no tools of its own; actionProtocolHelper (toolsOf, schemaOf, render, read, protocolOf), the LlmPlugin.toolProtocol hook and ModelConfig.toolProtocol, the one-action-per-round rule with batching inside the args, and the four rejection kinds handed back to the performer.
metadata:
  purposes: agent
  mentions: actionProtocolHelper, createActionProtocolHelper, ToolProtocol, toolProtocol, ActionRejectionKind, ActionRejection, ActionReading, ActionTool, ActionToolInput, DEFAULT_TOOL_PROTOCOL, ACTION_TOOL_KEY, ACTION_ARGS_KEY, ACTION_REPLY_FORMAT, ACTION_MAX_ERRORS
---
<!-- AUTO-GENERATED — do not edit. Regenerate via sync-agent-meta. -->

# @owlmeans/llm — The action protocol

Some performers answer structured JSON but cannot bind tools (a delegated performer outside the
process, a JSON-only endpoint). For them a tool call is ONE structured reply per round,
`{ "tool": "<name>", "args": { … } }`, validated against the union of the bound tools' shapes and
read back as an ordinary LangChain `ToolCall` — so every tool loop above it runs unchanged.

## Choosing the protocol

- `LlmPlugin.toolProtocol?(config)` answers `'native'` (the provider's own tool calling) or
  `'action'`. Every built-in plugin is native and declares no hook.
- `ModelConfig.toolProtocol` lets a config decide, for a plugin whose hook reads it (the delegated
  plugin of `@owlmeans/llm-delegate`; skill `llm-delegate`). It is never inherited by a fallback on
  another provider.
- `actionProtocolHelper.protocolOf(plugin, config?)` is the one reader: the hook's answer, else
  `DEFAULT_TOOL_PROTOCOL` (`'native'`). Absent hook, absent config field: nothing changes.

## The helper (`actionProtocolHelper`, `@owlmeans/llm/helpers`)

Provider-neutral and deterministic — the same tools give the same schema and the same catalogue
bytes, so a catalogue in a prompt keeps the cached prefix stable.

| Member | Does |
|---|---|
| `toolsOf(tools)` | the neutral catalogue (`ActionTool { name, description?, parameters }`), in order: function-wrapped definitions unwrapped, a structured tool's zod schema converted to JSON schema, `$schema` dropped; a nameless tool is left out, of two with one name the first wins |
| `schemaOf(tools)` | the JSON schema of one action: `anyOf` one branch per tool `{ tool: <const name>, args: <its schema> }`, both required, plus the names as an `enum` on `tool` for a reader that does not follow `anyOf` |
| `render(tools)` | a compact prompt catalogue under `Tools:` — per tool its name and description, its args as a one-line type (`{ paths: string[], from?: integer }`, objects below depth 3 as `object`), one line per described argument |
| `read(reply, tools)` | one reply (text or an already-parsed value) as `{ ok: true, calls: [ToolCall] }` or `{ ok: false, rejection }`; never throws |
| `protocolOf(plugin, config?)` | the protocol a plugin asks for (above) |

Accepted tool shapes: `ActionTool`, `{ type: 'function', function: { name, description, parameters } }`
and a structured tool carrying `schema` (zod or JSON schema) — whatever a model's `bindTools` receives.
`schemaOf` cannot carry tool schemas with local `$defs`/`$ref`: inline them, or validate per tool only.

## Reading a reply

- Text may wrap the object in a code fence or prose; `args` may be a JSON string; an absent `args` is
  `{}` unless other keys sit beside `tool` (then the arguments were misplaced: refused).
- Arguments are coerced to the schema (`jsonHelper.coerceToSchema`), then validated with Ajv; a tool
  schema Ajv cannot compile is logged and its calls are read unchecked (the author's defect, not the
  performer's).
- The accepted call carries no id — the caller assigns one.
- ONE action per reply. Batching happens inside one action's arguments (`read.paths[]`,
  `patch.files[]`, `search.queries[]`), never as a list of actions.

| `ActionRejectionKind` | When |
|---|---|
| `prose` | no JSON value at all: text instead of an action, or an empty reply |
| `shape` | JSON, but not ONE object `{ tool, args }`: a list, a scalar, no tool name, args beside `tool`, `args` not an object |
| `unknown-tool` | the named tool is not in the catalogue — the reason lists the available names |
| `invalid-args` | the args fail the tool's schema — `errors` lists up to `ACTION_MAX_ERRORS` (8) as `<pointer> <message>` |

Every `reason` is written to be handed back to the performer as is; prose and shape refusals end with
`ACTION_REPLY_FORMAT`. A loop that repairs refusals bounds the repairs itself (the delegated model:
`retryHelper`, at most 2 per round).

## Tests

`tests/action-protocol.spec.ts` pins the union schema and that it validates exactly the actions it
describes, the accepted tool shapes, the deterministic catalogue, every read path and refusal, and
`protocolOf`'s default. It imports `zod`, declared as a dev dependency.

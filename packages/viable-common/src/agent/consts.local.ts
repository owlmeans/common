import { AgentMarkdownKind, AgentMessageRole, AgentStructuredKind } from './consts.js'

export const documentActions: Record<string, AgentMarkdownKind> = {
  'write-specification': AgentMarkdownKind.Specification,
  'summarize-specification': AgentMarkdownKind.Specification,
  'write-design-concept': AgentMarkdownKind.DesignDocument,
  'describe-ui-component': AgentMarkdownKind.DesignDocument,
  'describe-ui-screen': AgentMarkdownKind.DesignDocument,
  'describe-ui-layout': AgentMarkdownKind.DesignDocument,
}

export const codeActions = new Set(['code', 'update-code', 'update-code-full', 'update-contract'])

/**
 * Edit blocks over a TypeScript contract file (`<edit op=… at=…>` with source inside). Their tags
 * read as JSX to the language heuristics, so the language is the action's, never the text's.
 */
export const contractActions = new Set(['update-contract'])

/**
 * The model's schema makes the final output self-describing; while it streams, the helper action
 * gives the client the same semantic cue before a complete JSON value exists.
 */
export const structuredActions: Record<string, AgentStructuredKind> = {
  'choose-files-for-fix': AgentStructuredKind.ArtifactSelection,
  'list-files-to-fix': AgentStructuredKind.ArtifactSelection,
  'extract-user-stories-from-spec': AgentStructuredKind.WorkcardPlan,
  'derive-connecting-stories': AgentStructuredKind.WorkcardPlan,
  'derive-area-scaffold-stories': AgentStructuredKind.WorkcardPlan,
  'describe-ux-story-transitions': AgentStructuredKind.TransitionPlan,
  'find-entrypoint-for-screen': AgentStructuredKind.EntrypointSelection,
  'describe-api-access': AgentStructuredKind.AccessPolicy,
  'describe-screen-access': AgentStructuredKind.AccessPolicy,
  'plan-scaffold': AgentStructuredKind.ScaffoldPlan,
  'runtime-gate': AgentStructuredKind.RuntimeDecision,
  'detect-story-with-home-screen': AgentStructuredKind.CandidateRanking,
}

/**
 * Classifies known model output by source AND shape. The `value` comes from a caller's JSON
 * parser; this runtime-free package intentionally never repairs or parses streamed JSON itself.
 */
/**
 * Actions run by an unconstrained tool-calling loop (the coding agent, the repair/architect/
 * lookup sub-agents, source extraction) rather than a single pinned-schema call. Their tool calls
 * are file/shell operations, not model-schema output, so they always render as ToolCalls even
 * when a call's arguments happen to shape-match a schema kind — `read_sources({ files })` looks
 * exactly like an ArtifactSelection.
 */
export const agentLoopActions = new Set([
  'coding-agent-ask', 'arbitrary-modification', 'fix-agent', 'architect', 'declaration-lookup',
  'source-extract',
])

/**
 * The action prefix of a HYBRID pipeline step's conversation rounds (`hybrid:<step>:<phase>`, the
 * agent library's `HYBRID_ACTION_PREFIX` and its separator). Such a round is loop activity like the
 * actions above: its `read_file`/`search`-like tool calls must never render as a selection card.
 */
export const HYBRID_LOOP_ACTION_PREFIX = 'hybrid:'

/** Who speaks in a step of a flow, by the longest beginning of its id: `design.look`, `dev.`. */
export const STEP_MESSAGE_ROLES: Readonly<Record<string, AgentMessageRole>> = Object.freeze({
  'draft.': AgentMessageRole.Analytical,
  'draft.vision': AgentMessageRole.Product,
  'draft.name': AgentMessageRole.Product,
  'draft.design': AgentMessageRole.VisualDesign,
  'init.': AgentMessageRole.Analytical,
  'init.styles': AgentMessageRole.VisualDesign,
  'init.scaffold': AgentMessageRole.Developer,
  'design.': AgentMessageRole.Analytical,
  'design.vision': AgentMessageRole.Product,
  'design.experience': AgentMessageRole.Ux,
  'design.look': AgentMessageRole.VisualDesign,
  'design.architecture': AgentMessageRole.Architect,
  'design.operations': AgentMessageRole.Architect,
  'dev.': AgentMessageRole.Developer,
  'test.': AgentMessageRole.Developer,
  'test.diagnose': AgentMessageRole.Architect,
  'test.fix': AgentMessageRole.Repair,
  'compose.': AgentMessageRole.Orchestrator,
  'task.': AgentMessageRole.Orchestrator,
  'request.': AgentMessageRole.Orchestrator,
  'card.': AgentMessageRole.Analytical,
  'cards.': AgentMessageRole.Orchestrator,
})

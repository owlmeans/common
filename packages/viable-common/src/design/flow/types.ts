// Kept as a type: a closed string union, written as a literal by the design's `flow` step.
/**
 * Who performs one step of a flow: a person in the flow's area, the application itself (a page that
 * answers, a scheduled job), its LLM agent, or a queue consumer.
 */
export type FlowStepActor = 'person' | 'system' | 'agent' | 'worker'

// Kept as a type: a closed string union, written as a literal by the design's `flow` step.
/**
 * What a step needs in place before it runs: a `record` an earlier step creates (or a seed), a `config`
 * value the person sets, a provider `credential`, or `seed` data the application ships.
 */
export type FlowPrerequisiteKind = 'record' | 'config' | 'credential' | 'seed'

/**
 * One prerequisite of a flow step (F5): declared so it is shown to the person at confirm and on the card,
 * and — for a `record` — so the seams audit can check that an earlier step produces it.
 */
export interface FlowContractPrerequisite {
  kind: FlowPrerequisiteKind
  /**
   * `record` and `seed`: the entity, by name (as {@link FlowContractEntity.name}); `config`: the configuration
   * name; `credential`: the provider whose credentials it needs.
   */
  name: string
  /** What must hold of it, in the product's words — a record's state ("published"), what a key is for. */
  note?: string
}

// Kept as a type: a closed string union, written as a literal by the design's `system` step.
/**
 * How the browser reaches an entity's records: through the stock planning API the project already has (`mount`),
 * through endpoints of the application's own (`endpoints`), or through such endpoints where each person reaches their
 * own records alone (`private`).
 */
export type FlowRecordReach = 'mount' | 'endpoints' | 'private'

/**
 * One entity the flows create, read or need (F5): where its records are kept, how people reach them and what creates
 * the first record a later step reads.
 */
export interface FlowContractEntity {
  /** The entity, by name as the design's entities and types name it. */
  name: string
  /** Where its records are kept: a resource of the design (by alias or path) or a client store (by path). */
  storage?: string
  /**
   * How the browser reaches them — a decision of the design, never a guess of a check: what reads the code against the
   * design believes it. Absent — an older design, or records no screen reads: the design's api groups show it.
   */
  reach?: FlowRecordReach
  /**
   * What creates its first record: a hop of the contract (`F1#2`; `US-1.F1#2` in a run design that builds
   * several units) or `seed` (`FLOW_SEED_CREATOR`) — a seed that runs before any flow.
   */
  creator?: string
}

/**
 * One step of a main flow and the seams it crosses, screen to resource.
 *
 * Every seam names a piece of the SAME design by its own key — the screen's alias, the action's name,
 * the store's, the endpoint's, the model's and the resource's paths — so a deterministic validator can
 * check on save that each one exists and that the hop between two neighbours is wired. A step names
 * only the seams it crosses: a step that stays on the page names no endpoint.
 */
export interface FlowContractStep {
  /** The step as the person would tell it, in their language. */
  text: string
  actor: FlowStepActor
  /** The screen it happens on, by its entrypoint alias. */
  screen?: string
  /** The action the actor takes there, by name. */
  action?: string
  /** The client store that carries it, by path. */
  store?: string
  /** The endpoint it calls, by route (`POST /tasks`) or protocol alias; the hop audit resolves it to its handler. */
  endpoint?: string
  /** The model that answers it, by path. */
  model?: string
  /** The resource it reads or writes, by path. */
  resource?: string
  /** The access rule guarding it, by alias. */
  guard?: string
  /**
   * The audience of the pieces it crosses (F5): the area, by key, whose people its screen serves and its
   * endpoint answers — a screen may call only an endpoint whose audience includes its area.
   */
  audience?: string
  /** The entities whose records it creates, by name. */
  creates?: string[]
  /** The entities whose records it reads, by name — each needs a creator before this step. */
  reads?: string[]
  /** What must be in place before it runs. */
  prerequisites?: FlowContractPrerequisite[]
  /** The acceptance criteria this step proves, by id — the design refs the requirement ledger reads. */
  criteria: string[]
}

/**
 * One flow of the contract. `id` is the acceptance flow's (`F1` on a story card); hop `n` of it is
 * addressed as `hop:<id>#<n>` (1-based) by a plan and its audit.
 */
export interface FlowContractFlow {
  id: string
  /** The unit (story code) it belongs to, on a run design that builds several. */
  unit?: string
  steps: FlowContractStep[]
}

/**
 * The work card design's flow contract (`WorkcardDesign.flow`): each main-flow step with its seams
 * (screen → action → store → endpoint → model → resource). Optional: a design written before the
 * `flow` step carries none, and `WORKCARD_DESIGN_VERSION` does not change for it.
 */
export interface FlowContract {
  flows: FlowContractFlow[]
  /** The entities the flows create, read or need — storage and first-record creator per entity (F5). */
  entities?: FlowContractEntity[]
}

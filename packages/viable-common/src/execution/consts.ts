
/**
 * Level and effort tiers are owned by `@owlmeans/llm-common` — re-exported here so a
 * consumer of the viable contracts never needs a second import.
 */
export { ExecutionEffort, ExecutionLevel } from '@owlmeans/llm-common'

/**
 * Serializable role name for model selection. Lives in `common` so the platform,
 * the serialized execution state, and a future queue consumer can all name roles.
 *
 * The generic `ModelRole` in `@owlmeans/llm-common` is an open `string`; this enum is
 * viable's concrete instance of it.
 */
export enum ModelRole {
  SeniorBA = 'senior-ba',
  MiddleBA = 'middle-ba',
  SeniorUIDeveloper = 'senior-ui-developer',
  ProduceManager = 'product-manager',
  MiddleDesigner = 'middle-designer',
  SeniorDesigner = 'senior-designer',
  SeniorDeveloper = 'senior-developer',
  ViewArchitect = 'view-architect',
  DataArchitect = 'data-architect',
  ApiArchitect = 'api-architect',
  DevOrchestrator = 'dev-orchestrator',
  Utility = 'utility',
  Picker = 'picker',
  /** The content gate's senior reviewer: judges what a person wrote, rewrites a refused text. */
  SecurityExpert = 'security-expert',
  /** The content gate's cheaper screen over text the platform drafted from a person's material. */
  JuniorSecurityExpert = 'junior-security-expert',
  /** Runs the provider-hosted web search of online research — a model with a search tool. */
  Researcher = 'researcher',
  /** Writes shared, server and web code; never a test file. */
  SliceCoder = 'slice-coder',
  /** Writes integration tests; never a source file. */
  TestAuthor = 'test-author',
  /** Writes browser tests from a card's criteria. */
  E2eAuthor = 'e2e-author',
  /** Drives the running app in a browser as each audience, along the criteria, and records a verdict. */
  Explorer = 'explorer',
  /** Rules a dispute between a coder and a test author, and answers a judged check; a different model from the coder's. */
  Judge = 'judge',
  /** Reviews a card that cannot pass for conflicts between its design and requirements, and proposes the fix. */
  Restorer = 'restorer',
  /** Writes a card's flows, criteria and flow contract, reading every requirement. */
  FlowArchitect = 'flow-architect',
}

/** What a project card made by an earlier engine may still hold in `workMode`. No run reads it. */
export enum WorkMode {
  Linear = 'linear',
  Hybrid = 'hybrid',
}

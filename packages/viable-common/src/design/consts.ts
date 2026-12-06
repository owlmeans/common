/**
 * The design shape's own version.
 *
 * A mismatch REFUSES; it never adapts. A design is read back days after it was written, by code
 * that has since changed — and a reader that "adapted" an older shape would be guessing which of
 * the fields it is missing were absent because they had not been designed and which because the
 * shape did not have them yet. Those are different questions with different answers.
 */
import type { WorkcardActionMethod, WorkcardActionModel, WorkcardDesignBotTrigger, WorkcardDesignRuntime } from './types.js'

export const WORKCARD_DESIGN_VERSION = 1

/** How far a design may drift from the project it was written against before it is stale. */
export enum DesignStaleness {
  /** Usable as it stands. */
  Fresh = 'fresh',
  /** Written under another shape version. Refuse. */
  Version = 'version',
  /** The story's own narrative changed. Re-design. */
  Narrative = 'narrative',
  /** The project's specification, vision or design system changed. Warn and continue. */
  Project = 'project',
  /** The generated tree moved under it. Re-run the stages that read the tree. */
  Tree = 'tree',
}

/**
 * What a development learned about a card that its design did not say — the kind of one
 * `WorkcardDesign.learned` fact, appended by the development's alignment. A wire value: never renamed.
 */
export enum WorkcardLearnedKind {
  /** A piece the run deferred to a later card or run. */
  Deferred = 'deferred',
  /** A piece that needed retries before it held. */
  Retried = 'retried',
  /** Something the card asks for that was not delivered (an undelivered label). */
  Undelivered = 'undelivered',
  /** A smoke check that failed. */
  Smoke = 'smoke',
  /** A conformance or type repair the run had to make. */
  Conformance = 'conformance',
  /** A package the run refused or could not install. */
  Package = 'package',
  /** Where what was built deviates from the design. */
  Deviation = 'deviation',
}

/** The most facts one design's `learned` list keeps. */
export const WORKCARD_LEARNED_MAX = 64

/** The longest text one learned fact carries. */
export const WORKCARD_LEARNED_TEXT_MAX = 2000

/** Who acts in a story. */
export enum WorkcardActor {
  /** A person, in one of the four areas. Every story until something says otherwise. */
  Human = 'human',
  /**
   * The application's own LLM agent.
   *
   * An EPHEMERAL role: it holds no permissions and has no area of its own, because there is nobody
   * to sign in as it. A story belongs to it when the work is the agent's — the human half is a
   * separate, paired story that starts the work and watches it.
   */
  Agent = 'agent',
  /** A queue consumer. Ephemeral in exactly the same sense. */
  Worker = 'worker',
}

/** The ephemeral actors — those a permission may never be granted to. */
export const EPHEMERAL_ACTORS: WorkcardActor[] = [WorkcardActor.Agent, WorkcardActor.Worker]

/**
 * The three shapes that can perform work with a model, cheapest first.
 *
 * They are not interchangeable and the difference is who decides the order. A CALL is one prompt
 * and one answer; a PIPELINE runs steps this application named in advance; an AGENT is handed
 * tools and works out its own path. Each step up buys capability with latency, money and a
 * failure mode, so the right answer is the simplest shape that does the job — and for most work
 * that asks for a model at all, it is a call.
 */
export enum WorkcardAgentKind {
  /** One prompt, one answer, optionally schema-shaped. The default. */
  Call = 'call',
  /** Ordered steps decided by the application, not by the model. */
  Pipeline = 'pipeline',
  /** The model chooses its own path through the tools it was given. */
  Agent = 'agent',
}

/** What a design carries when nobody has asked the question — and when the answer was "no". */
export const NO_RUNTIME: WorkcardDesignRuntime = {
  actor: WorkcardActor.Human,
  worker: false,
  jobs: [],
  agents: [],
  kv: false,
}

/** Every {@link WorkcardDesignBotTrigger}, for a schema's `enum`. */
export const WORKCARD_BOT_TRIGGERS: WorkcardDesignBotTrigger[] = ['keywords', 'all', 'command', 'addressed']

/** Every {@link WorkcardActionMethod}, for a schema's `enum`. */
export const WORKCARD_ACTION_METHODS: readonly WorkcardActionMethod[] = Object.freeze(['POST', 'GET'])

/** The method of an action that names none. */
export const WORKCARD_ACTION_DEFAULT_METHOD: WorkcardActionMethod = 'POST'

/** Every {@link WorkcardActionModel}, for a schema's `enum`. */
export const WORKCARD_ACTION_MODELS: readonly WorkcardActionModel[] = Object.freeze(['call', 'job'])

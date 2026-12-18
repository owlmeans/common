
export enum SpecCategory {
  BA = 'ba',
  UX = 'ux',
  UI = 'ui'
}

/**
 * The four screens that hold a flow together.
 *
 * A flow step acts on ONE record and never says how its actor reached it — which of the hundreds
 * waiting for them they opened, where they saw it was waiting at all, or where they look afterwards
 * to find out what became of it. These are the four shapes that answer that question.
 *
 * The taxonomy is CLOSED on purpose: a kind nothing derives is a screen nobody asked for, and every
 * story here costs a full develop run the project's owner pays for.
 */
export enum ConnectingUserStoryKind {
  /** The list of records waiting for THIS actor to perform their step. Derived from a hand-off. */
  Queue = 'queue',
  /** The directory of a kind of record, where an actor finds and opens the one they mean. */
  Index = 'index',
  /** One record gathered — what has happened to it, and the flow actions that start from it. */
  Record = 'record',
  /** An actor's own submissions and the state each reached. The sending side of a hand-off. */
  Tracker = 'tracker',
}

/**
 * Which half of the analysis a story came from.
 *
 * `flow` stories implement the numbered steps of the main flow — each adds value to one record.
 * `connective` stories are what a person needs to get from one step to the next. Persisted on the
 * story card as `fields.kind`, so the distinction survives the pipeline that drew it.
 */
export enum UserStoryKind {
  Flow = 'flow',
  Connective = 'connective',
  /**
   * A story the requester explicitly asked for that no main-flow step covers.
   *
   * Never primary and never a landing candidate: it exists because a stated requirement would
   * otherwise be dropped, not because the flow needs it.
   */
  Requested = 'requested',
}

/**
 * The four levels a stated requirement speaks to — what each one must do for it.
 *
 * `tech` is the architecture and data level (packages included), `ba` the business rules, `ux`
 * the behaviour and flow, `ui` the look. A requirement carries a text for the levels it touches
 * and nothing for the others.
 */
export enum RequirementPart {
  Tech = 'tech',
  Ba = 'ba',
  Ux = 'ux',
  Ui = 'ui',
}

/** The parts in the one order every rendering lists them in. */
export const REQUIREMENT_PARTS: readonly RequirementPart[] = Object.freeze([
  RequirementPart.Tech, RequirementPart.Ba, RequirementPart.Ux, RequirementPart.Ui,
])

/** What a stated requirement asks for. */
export enum RequirementKind {
  /** A kind of user does something the product must support. */
  UserStory = 'story',
  /** How something must work, be stored, look or behave. */
  Rule = 'rule',
  /** The platform already provides it. */
  Platform = 'platform',
  /** It asks for a stack or infrastructure the platform replaces; the note says what it does instead. */
  Unsupported = 'unsupported',
}

/** Where a stated requirement was quoted from. */
export enum RequirementSource {
  /** The project prompt — ids `R1`, `R2`, … */
  Prompt = 'prompt',
  /** A story a person typed — ids `S1`, `S2`, … */
  UserStory = 'story',
  /** What a work card's attached files state, quoted from their transcripts — ids `M1`, `M2`, … */
  Material = 'material',
}

/** The shape version of a stored requirements document. */
export const REQUIREMENTS_VERSION = 1
/**
 * The most requirements one prompt was split into.
 *
 * @deprecated The engine no longer applies it: nothing a requester stated is cut. Kept exported for old
 * importers; a caller that still refuses or cuts at it diverges from the engine.
 */
export const REQUIREMENTS_CAP = 40
/**
 * The most `requested` stories `requirementsHelper.mergeRequested` keeps by default. A caller that gives
 * every story requirement no story performs its requested story passes `{ cap: Number.POSITIVE_INFINITY }`.
 */
export const REQUESTED_USER_STORY_CAP = 12
/**
 * The most stories a person's typed story was split into.
 *
 * @deprecated The engine no longer applies it: every separate story the text asks for is kept. A caller that
 * still cuts at it diverges from the engine.
 */
export const USER_STORY_SPLIT_CAP = 3
/**
 * The most characters of a requester's text one requirements call reads. A longer text is split into
 * chunks of at most this many, by paragraph or list item, each repeating the paragraph before it — read
 * one call per chunk, never cut.
 */
export const REQUIREMENTS_CHUNK_CHARS = 6000
/**
 * From this many stated `story` and `rule` requirements on, the approval (gate G1) advises the person to
 * consider splitting the project — advice beside the gate, never a refusal and never a cut.
 */
export const REQUIREMENTS_REVIEW_THRESHOLD = 80
/**
 * A story carrying more requirements than this gets a split proposal the person sees — a proposal,
 * never a cut: the story keeps every requirement until the person accepts the split.
 */
export const STORY_REQUIREMENTS_SOFT_MAX = 6

/** The id prefix of a requirement quoted from the project prompt. */
export const REQUIREMENT_PROMPT_PREFIX = 'R'
/** The id prefix of a requirement quoted from a person's story. */
export const REQUIREMENT_USER_STORY_PREFIX = 'S'
/** The id prefix of a requirement quoted from a work card's attached files. */
export const REQUIREMENT_MATERIAL_PREFIX = 'M'

/** A stated requirement's id — one of the three prefixes and a number: `R1`, `S2`, `M3`. */
export const REQUIREMENT_ID_PATTERN = '^[RSM][0-9]+$'

/**
 * The titles of the specification sections stated requirements add, rendered as `## <title>`.
 *
 * Numbered after the four sections the brief already carries, so a person reads them as the same
 * document. Byte-stable: a confirmed specification is matched back by its markers, never by these.
 */
export const REQUIREMENTS_SECTION_CAPABILITIES = 'Section 5. Requested capabilities'
export const REQUIREMENTS_SECTION_RULES = 'Section 6. Business rules'
export const REQUIREMENTS_SECTION_TECHNICAL = 'Section 7. Technical requirements'
export const REQUIREMENTS_SECTION_EXPERIENCE = 'Section 8. UX and UI requirements'
export const REQUIREMENTS_SECTION_PLATFORM = 'Section 9. Provided by the platform'

/** Sections 5–9, in order. */
export const REQUIREMENTS_SECTIONS: readonly string[] = Object.freeze([
  REQUIREMENTS_SECTION_CAPABILITIES,
  REQUIREMENTS_SECTION_RULES,
  REQUIREMENTS_SECTION_TECHNICAL,
  REQUIREMENTS_SECTION_EXPERIENCE,
  REQUIREMENTS_SECTION_PLATFORM,
])

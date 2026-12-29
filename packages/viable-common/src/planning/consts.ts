import { CodeScope, CodeStyle, type CodePolicy } from '@owlmeans/planning'
import type { ViableBlueprintBy, ViableCapabilityBy } from './types.js'

/**
 * The OwlMeans Viable vocabulary over `@owlmeans/planning`.
 *
 * A project, a user story and the documents behind them are planning WORKCARDS of the types
 * declared here. Everything generic — the record, the transition, the fold, the store, the protocol
 * tree — belongs to the planning packages; what a Viable project or story IS, which statuses it
 * moves through and which documents it carries, is declared once in this module and read by every
 * runtime that writes one.
 */

/** A Viable project — the card every story, document and platform record of a product hangs under. */
export const VIABLE_PROJECT_TYPE = 'viable:project'
/** A user story — the unit of development a person starts. */
export const VIABLE_USER_STORY_TYPE = 'viable:user-story'
/**
 * A spec CARD — a container of work built together in one pass. Not `viable:spec`, which is the type
 * of every DOCUMENT a card carries.
 */
export const VIABLE_SPEC_CARD_TYPE = 'viable:spec-card'
/** A feature — one capability for one role; a container of the stories, improvements and tasks that build it. */
export const VIABLE_FEATURE_TYPE = 'viable:feature'
/** A task — work with no code: configuration, variables, secrets, data changes, backups. */
export const VIABLE_TASK_TYPE = 'viable:task'
/** Every document a project or story card carries (specification, vision, design system, plans). */
export const VIABLE_SPEC_TYPE = 'viable:spec'

/** An improvement — a planned change to what exists, built from the shortest set of story steps. */
export const VIABLE_IMPROVEMENT_TYPE = 'viable:improvement'

/**
 * A bugfix — something that already exists and MISBEHAVES, put right. Improvement-shaped: the planned
 * run (`vib:work:run`), the `change` gate and free flight's billing. Not {@link VIABLE_BUG_TYPE}, the
 * reserved type kept for legacy data.
 */
export const VIABLE_BUGFIX_TYPE = 'viable:bugfix'

/**
 * Reserved card types. Declared in full so their code prefix and flow are decided once, and
 * deliberately absent from the project type's `cardTypes`: nothing may create one yet.
 */
export const VIABLE_BUG_TYPE = 'viable:bug'
export const VIABLE_REQUIREMENT_TYPE = 'viable:requirement'

/**
 * Every kind of WORK card — what a person creates, starts and retypes on the board. All six run the
 * one work flow ({@link VIABLE_WORK_FLOW}) and carry the same document slots, so a retype never
 * orphans a status or a document.
 */
export const VIABLE_WORK_TYPES: readonly string[] = Object.freeze([
  VIABLE_USER_STORY_TYPE, VIABLE_SPEC_CARD_TYPE, VIABLE_FEATURE_TYPE, VIABLE_IMPROVEMENT_TYPE, VIABLE_TASK_TYPE, VIABLE_BUGFIX_TYPE,
])

/**
 * The work cards that hold members: a spec (features, stories, improvements, tasks — another spec by
 * the schema only, the board refuses it) and a feature (stories, improvements, tasks). The project
 * stays a member's primary parent; the container is its second `parents` entry.
 */
export const VIABLE_CONTAINER_TYPES: readonly string[] = Object.freeze([VIABLE_SPEC_CARD_TYPE, VIABLE_FEATURE_TYPE])

/** The work cards that hold nothing. */
export const VIABLE_LEAF_TYPES: readonly string[] = Object.freeze([VIABLE_USER_STORY_TYPE, VIABLE_IMPROVEMENT_TYPE, VIABLE_TASK_TYPE, VIABLE_BUGFIX_TYPE])

/** What a spec card may hold. */
export const VIABLE_SPEC_CARD_MEMBERS: readonly string[] = Object.freeze([
  VIABLE_FEATURE_TYPE, VIABLE_USER_STORY_TYPE, VIABLE_IMPROVEMENT_TYPE, VIABLE_TASK_TYPE, VIABLE_SPEC_CARD_TYPE, VIABLE_BUGFIX_TYPE,
])

/** What a feature may hold. */
export const VIABLE_FEATURE_MEMBERS: readonly string[] = Object.freeze([VIABLE_USER_STORY_TYPE, VIABLE_IMPROVEMENT_TYPE, VIABLE_TASK_TYPE, VIABLE_BUGFIX_TYPE])

export const VIABLE_PROJECT_FLOW = 'viable:project'
export const VIABLE_WORKCARD_FLOW = 'viable:user-story'
/**
 * The flow every work card runs. Its id stays `viable:user-story` — every card's `flows` map stores
 * it — so this is the same value under the name that reads right for a spec, a feature or a task.
 */
export const VIABLE_WORK_FLOW = VIABLE_WORKCARD_FLOW
/** The one-status flow a document runs — a specification has no lifecycle of its own. */
export const VIABLE_SPEC_FLOW = 'viable:spec'

/**
 * The work flow's status keys.
 *
 * Byte-identical to the strings a story has always carried — the frontmatter of
 * `docs/stories/<code>.md`, connector status rendering, the board's columns, their i18n
 * keys and every end-to-end selector read these exact values. A key is a wire contract and is
 * never renamed.
 *
 * A card is DESIGNED before it is developed: `planned → in-design → designed → in-progress →
 * completed | failed`, with `design-failed` when the design run fails, is stopped or drops the card.
 */
export enum ViableWorkcardStatus {
  /** Not designed yet. */
  Planned = 'planned',
  /** Intrinsically IN PROGRESS: a design run is working on the card. */
  InDesign = 'in-design',
  /**
   * Intrinsically PLANNED, and drawn in the In design lane: the design failed, was stopped or dropped the
   * card — the reason is the card's `fields.warning`. A retry is `start` (design, then develop).
   */
  DesignFailed = 'design-failed',
  /**
   * Intrinsically PLANNED on purpose: a designed card waits for the person's Start, and every reader that
   * picks the next action by intrinsic state (a connector's `run_card`) reads it as work still to start.
   */
  Designed = 'designed',
  /** The development run is building the card. */
  InProgress = 'in-progress',
  Completed = 'completed',
  /** Intrinsically PLANNED: a failed development is work still to do, and retrying it is `start`. Its design is kept. */
  Failed = 'failed',
  /**
   * Intrinsically PLANNED, drawn in the Testing lane: built, its browser-test stage waits for the person (or its
   * test run was stopped). A `start` continues the test stage (`in-testing`); built code stands behind it, so it is
   * neither deleted, selected, edited nor retyped.
   */
  Developed = 'developed',
  /**
   * Intrinsically IN PROGRESS, drawn in the Testing lane: a test run — writing tests, running them or exploring
   * the running app — holds the card, possibly parked on a person's question.
   */
  InTesting = 'in-testing',
  /**
   * Intrinsically PLANNED, drawn in the Gaps lane: the card holds open gaps (its `gaps` document). It leaves by
   * Fix gaps (`restore`), by a manual fix and a Start, or by Accept gaps (`accept`).
   */
  Gaps = 'gaps',
}

/**
 * The work flow's transitions. One name may carry several rules; the rule naming the current status wins
 * (`statusHelper.ruleOf`), so `start` always means "go on" from wherever the card stands.
 */
export enum ViableWorkcardTransition {
  /**
   * The person's Start / Retry: `planned | design-failed → in-design` (design, then develop) and
   * `designed | failed → in-progress` (develop).
   */
  Start = 'start',
  /**
   * `failed | designed → in-design`, then on into development. The rules substitute it for a `start` on a failed
   * card with no current design (or a failed container holding open members without one); a person executes it
   * directly as Realign first on a designed card whose text or requirements changed since its design.
   */
  StartDesign = 'start-design',
  /** `planned | design-failed | designed | failed → in-design` — the person's Design: design only (realign a design it has). */
  Design = 'design',
  /** `in-design → designed` — a design-only run (and a designed member) succeeded. */
  FinishDesign = 'finish-design',
  /** `in-design → in-progress` — a design run whose Start goes on into development. */
  Develop = 'develop',
  /** `in-design → design-failed` — the design failed, was stopped, crashed, stalled or dropped the card. */
  FailDesign = 'fail-design',
  /** `in-progress → completed`. */
  Complete = 'complete',
  /** `in-progress → failed`. */
  Fail = 'fail',
  /** `completed → in-progress` — an undelivered member built again by its container. */
  Rebuild = 'rebuild',
  /**
   * The manual recovery: `design-failed | failed | completed → planned` (Return to planning),
   * `in-progress → designed` (Back to Designed, and a development's stop or crash rollback) and the
   * legacy no-op `planned → planned`. A designed card never goes back to planned through it.
   */
  Reset = 'reset',
  /** `* → planned` — reinitialization, and members a failed design had not designed. Refused on a person's channel. */
  Replan = 'replan',
  /** `in-progress → in-testing` — a development hands the card over to its browser-test stage. The platform's. */
  Test = 'test',
  /** `developed | completed | gaps → in-testing` — the person's Write tests: author the card's browser tests. */
  WriteTests = 'write-tests',
  /** `developed | completed | gaps → in-testing` — the person's Run tests: run the card's tests as they stand. */
  RunTests = 'run-tests',
  /** `developed | completed | gaps → in-testing` — the person's Explore: an exploration of the running app. */
  Explore = 'explore',
  /** `in-testing → developed` — a test run ended short of a verdict (stopped, or authored only). The platform's. */
  FinishTests = 'finish-tests',
  /** `in-progress | in-testing → gaps` — a run ended with open gaps (`CardOutcome.status = gaps`). The platform's. */
  Park = 'park',
  /** `gaps → in-progress` — the person's Fix gaps: the restoration run. */
  Restore = 'restore',
  /** `gaps → completed` — the person's Accept gaps: the card is done as it stands. Starts no run. */
  Accept = 'accept',
}

/**
 * The person's TEST starts — `write-tests`, `run-tests`, `explore`: each moves a developed, completed or gaps
 * card into `in-testing` and sets a test run going.
 */
export const VIABLE_TEST_START_TRANSITIONS: readonly ViableWorkcardTransition[] = Object.freeze([
  ViableWorkcardTransition.WriteTests, ViableWorkcardTransition.RunTests, ViableWorkcardTransition.Explore,
])

/**
 * Where a test run returns a card it ends without a verdict — the status a test start left
 * (`fields.testFrom`). `developed` for the development's own hand-over and a Start of a developed card.
 */
export const VIABLE_TEST_FROM_STATUSES: readonly ViableWorkcardStatus[] = Object.freeze([
  ViableWorkcardStatus.Developed, ViableWorkcardStatus.Completed, ViableWorkcardStatus.Gaps,
])

/**
 * What a test run does — told to the run by the start that set it going. A wire value of the agent's verify
 * protocol: never renamed.
 */
export enum ViableTestPhase {
  /** Write the card's browser tests (the person's Write tests; the development's hand-over, then `run`). */
  Author = 'author',
  /** Run the tests the card holds (Run tests). */
  Run = 'run',
  /** Explore the running app against the card's criteria (Explore). */
  Explore = 'explore',
  /** Go on with the test stage from where it stands: author what is missing, then run (a developed card's Start). */
  Auto = 'auto',
}

/** The phase each person's start into `in-testing` asks for — a `start` there is a developed card's Start. */
export const VIABLE_TEST_PHASE_OF: Readonly<Record<string, ViableTestPhase>> = Object.freeze({
  [ViableWorkcardTransition.WriteTests]: ViableTestPhase.Author,
  [ViableWorkcardTransition.RunTests]: ViableTestPhase.Run,
  [ViableWorkcardTransition.Explore]: ViableTestPhase.Explore,
  [ViableWorkcardTransition.Start]: ViableTestPhase.Auto,
})

/**
 * Whether a start carries browser tests when nothing says otherwise — the person's Start does (decision D11);
 * "Develop only" sends `fields.e2e: false`, and a project may set its own default (`fields.verification.e2e`).
 */
export const VIABLE_E2E_DEFAULT = true

/**
 * Which members of a container (a spec, a feature) a person's re-run builds again — the card menu's
 * Re-run failed and Run unfinished, the connector's `rerun_card`. A wire value: never renamed.
 */
export enum WorkRerunScope {
  /** Only the members whose status is `failed` or `design-failed`. */
  Failed = 'failed',
  /** Every member not completed — planned, designed, design-failed and failed. */
  Unfinished = 'unfinished',
}

export enum ViableProjectStatus {
  /** Created from a prompt, specification drafted, nothing provisioned. */
  Draft = 'draft',
  /** The owner confirmed the brief; initialization is running or has run. */
  Confirmed = 'confirmed',
  /** Initialization finished at least once. */
  Active = 'active',
  Archived = 'archived',
}

export enum ViableProjectTransition {
  Confirm = 'confirm',
  Activate = 'activate',
  Archive = 'archive',
  Reopen = 'reopen',
}

/** The single status a document holds. */
export enum ViableSpecStatus {
  Current = 'current',
}

/** The palette key a board renders a status with. Presentation data, carried on the flow. */
export enum ViableTone {
  Blue = 'blue',
  Yellow = 'yellow',
  Green = 'green',
  Red = 'red',
  Neutral = 'neutral',
  /** A design run working (`in-design`). */
  Violet = 'violet',
  /** A designed card waiting for its Start (`designed`). */
  Cyan = 'cyan',
  /** The browser-test stage: built and waiting (`developed`) or a test run working (`in-testing`). */
  Teal = 'teal',
  /** A card with open gaps (`gaps`). */
  Orange = 'orange',
}

/**
 * The specification slots Viable cards carry.
 *
 * Project: `specification`, `vision`, `design-system` (the brief), `scaffold` (the drawn plan) and
 * `requirements` (every stated requirement and the story codes it applies to). Every work card:
 * `design` and `requirements` (its slice, plus the ones quoted from a person's own text), `plan`,
 * `operations`, `proposals`, a container's `summary` and the platform-only `run-design` working copy —
 * one set for every work type, so a retype never orphans a document.
 * The co-located
 * `*.spec/.ux/.ui.md` files of a target are FILES, not slots — that prose already lives inside the
 * `design` payload — so `SpecCategory` is not a slot vocabulary.
 */
export enum ViableSpecCategory {
  Specification = 'specification',
  Vision = 'vision',
  DesignSystem = 'design-system',
  Scaffold = 'scaffold',
  Design = 'design',
  Requirements = 'requirements',
  /** A work card's run plan (`WorkPlan`): ordered members, steps, shared decisions, outcomes. */
  Plan = 'plan',
  /** A task's operations (`TaskOperations`): names, statuses, backup ids — never values. */
  Operations = 'operations',
  /** What a review proposes (`WorkProposals`): a feature's focus split, a spec's derived members. */
  Proposals = 'proposals',
  /**
   * A container's overview (`ContainerSummary`): what each member is, and the integration requirements that
   * bind members together — written at design, refreshed and marked met or unmet by development.
   */
  Summary = 'summary',
  /**
   * The run's WORKING COPY of the design (`WorkcardDesign`), platform-only: a run writes here, and only a
   * success publishes it to the person-visible `design` slots — a failed run leaves the earlier design intact.
   */
  RunDesign = 'run-design',
  /** A card's flows and their acceptance criteria (`AcceptanceDocument`, `ACCEPTANCE_VERSION`). */
  Acceptance = 'acceptance',
  /** A card's open, fixed and waived gaps (`CardGapsDocument`, `CARD_GAPS_VERSION`). */
  Gaps = 'gaps',
  /** The per-criterion results of the last run of each verification method (`TestReportDocument`). Read-only. */
  TestReport = 'test-report',
  /** The last run's gate, slices, criteria deltas, unavailability and usage (`RunReportDocument`). Read-only. */
  RunReport = 'run-report',
  /** One app's part of a monolithic spec, in Markdown — one document per app, referenced by the app's key. */
  SubSpec = 'sub-spec',
  /** A display snapshot of the requirement ledger a gate wrote (`RequirementLedger`, `REQUIREMENT_LEDGER_VERSION`). */
  Ledger = 'ledger',
  /** What the analysis drafted before confirm, for the person to approve (`CreationPlan`, `CREATION_PLAN_VERSION`). */
  CreationPlan = 'creation-plan',
  /** A card's role specifications, beside its `vision`: the analyst's, the UX and UI designers', the architect's. */
  Analysis = 'analysis',
  Ux = 'ux',
  Ui = 'ui',
  Architecture = 'architecture',
  /** How every action of a card is performed and who may do it (`ActionSheet`). */
  Actions = 'actions',
  /** Every attempt to make a card's failing tests pass (`FixLedger`). Read-only. */
  FixLedger = 'fix-ledger',
  /** What the steps of a card's last run told each other (`HandoffDocument`). Read-only. */
  Handoff = 'handoff',
  /** The project's own records, one document each, `ref` = the record's key. */
  Entity = 'entity',
  Screen = 'screen',
  Layout = 'layout',
  Test = 'test',
}

/** The role specifications of a work card, in the order they are written. */
export const VIABLE_ROLE_SPEC_CATEGORIES: readonly ViableSpecCategory[] = Object.freeze([
  ViableSpecCategory.Vision, ViableSpecCategory.Analysis, ViableSpecCategory.Ux, ViableSpecCategory.Ui, ViableSpecCategory.Architecture,
])

/** How many revisions of a `design`, `run-design`, `summary`, `scaffold` or `requirements` document the history must be able to answer. */
export const VIABLE_DESIGN_REVISIONS_KEPT = 3

/**
 * Relationship types between story cards.
 *
 * `follows` is WRITTEN: a connective story follows the flow story it was anchored after, created in
 * the same transition as the card. `shares-widget` and `shares-screen` are DECLARED ONLY — the
 * `scaffold` specification is their single authority, and a second copy as links would be a second
 * answer that can disagree with it.
 */
export enum ViableRelationship {
  Follows = 'follows',
  SharesWidget = 'shares-widget',
  SharesScreen = 'shares-screen',
  /** The project's records a card deals with — from the card to the record's document. */
  UsesEntity = 'uses-entity',
  UsesScreen = 'uses-screen',
  UsesLayout = 'uses-layout',
  VerifiedBy = 'verified-by',
}

/**
 * Where a write came from, carried on `PlanningScope.channel` and recorded on the transition's
 * `actor.channel`.
 *
 * It is never read from the wire: the manager API derives `Connect` from an access-token request
 * and `Web` from everything else; the agent writes as `Agent` or `Pipeline`. Three rules key on it
 * — the balance refusal class (`ConnectOutOfCredits` for `Connect`), re-formatting a narrative
 * (`Web`/`Connect` only), and the develop trigger (a committed `start` by `Web`/`Connect` only).
 */
export enum ViableChannel {
  Web = 'web',
  Connect = 'connect',
  Agent = 'agent',
  Pipeline = 'pipeline',
}

/** Who decided a work card's type: the person (an explicit choice, respected until the text changes) or the type check. */
export enum ViableTypeBy {
  Person = 'person',
  Model = 'model',
  /**
   * A create's MARKER, never a stored decision: the person left the type to the type check. A connector
   * create carries it to ask for the type check the connect channel otherwise skips (a legacy story tool
   * files what it names); the format rule files the card `model`.
   */
  Auto = 'auto',
}

/** The longest `fields.typeReason` a card keeps — why the type check retyped it, one or two sentences. */
export const VIABLE_TYPE_REASON_MAX = 1024

/**
 * The longest `fields.summary` a project card keeps — the short summary written at its creation (in the
 * person's language, cut at a word boundary) that lists and the project bar show instead of the prompt.
 */
export const VIABLE_PROJECT_SUMMARY_MAX = 256

/**
 * What a project's confirm asks the initialization to do — the choice at the specification approval:
 * draw the application for the preview only, or also implement its first spec right away. Carried
 * on the confirm transit's `changes.fields.initScope` (and so kept on the project card); absent is
 * the preview, as every confirm before the choice existed.
 */
/**
 * Who chose a project's case (`fields.caseBy`): the person, on the home screen or the structure step
 * (`person`), or the classifier (`model`). Absent on a project created before the choice existed.
 */
export const VIABLE_BLUEPRINT_SOURCES: readonly ViableBlueprintBy[] = Object.freeze(['person', 'model'])

/** Who granted a project's capabilities (`fields.capabilities.by`): a card's run that needed one (`agent`). */
export const VIABLE_CAPABILITY_SOURCES: readonly ViableCapabilityBy[] = Object.freeze(['agent'])

export enum ViableInitScope {
  Preview = 'preview',
  Implement = 'implement',
}

/**
 * The choice a confirm REQUEST carries (the manager's confirm body, the connector's
 * `confirmImplementation`): the preview only, or the spec implemented right away. Stored on the
 * project card as its {@link ViableInitScope} (`spec` → `implement`).
 */
export enum ViableImplementChoice {
  Preview = 'preview',
  Spec = 'spec',
}

/** Where a spec card came from. */
export enum ViableSpecOrigin {
  /** A person created it on the board. */
  Person = 'person',
  /** The initialization grouped the project's first stories into it. */
  Init = 'init',
  /** A conversion grouped the converted stories into it. */
  Conversion = 'conversion',
  /** A person ran several cards together. */
  Together = 'together',
  /** Run all placed the loose cards no existing container fitted into it. */
  RunAll = 'run-all',
  /** Free-flight triage filed it. */
  Triage = 'triage',
}

/** The channels a PERSON writes through. */
export const VIABLE_USER_CHANNELS: readonly string[] = Object.freeze([
  ViableChannel.Web, ViableChannel.Connect,
])

export const VIABLE_USER_STORY_CODE_PREFIX = 'US-'
export const VIABLE_SPEC_CARD_CODE_PREFIX = 'SPEC-'
export const VIABLE_FEATURE_CODE_PREFIX = 'FEAT-'
export const VIABLE_TASK_CODE_PREFIX = 'TASK-'
export const VIABLE_BUG_CODE_PREFIX = 'BUG-'
export const VIABLE_IMPROVEMENT_CODE_PREFIX = 'IMP-'
export const VIABLE_BUGFIX_CODE_PREFIX = 'FIX-'
export const VIABLE_REQUIREMENT_CODE_PREFIX = 'REQ-'
export const VIABLE_CARD_CODE_LENGTH = 5

/** `US-` + five uppercase characters, unique within the project. The code a target is keyed by. */
export const VIABLE_USER_STORY_CODE: CodePolicy = Object.freeze({
  prefix: VIABLE_USER_STORY_CODE_PREFIX,
  style: CodeStyle.Random,
  length: VIABLE_CARD_CODE_LENGTH,
  uppercase: true,
  uniqueWithin: CodeScope.Parent,
})

/**
 * A project's code is its alias — a slug unique within the organization.
 *
 * Minted by the platform's name ladder, which knows about retired aliases and refused hostnames;
 * a code policy only guards uniqueness, so a create always supplies the code.
 */
export const VIABLE_PROJECT_CODE: CodePolicy = Object.freeze({
  style: CodeStyle.Slug,
  uniqueWithin: CodeScope.Entity,
  // The alias moves: a rename changes it, and a refused preview certificate walks it to `alias-2`.
  // A story code never moves — the target's files are named after it.
  mutable: true,
})

/** `SPEC-` + five uppercase characters, unique within the project. */
export const VIABLE_SPEC_CARD_CODE: CodePolicy = Object.freeze({
  ...VIABLE_USER_STORY_CODE, prefix: VIABLE_SPEC_CARD_CODE_PREFIX,
})

/** `FEAT-` + five uppercase characters, unique within the project. */
export const VIABLE_FEATURE_CODE: CodePolicy = Object.freeze({
  ...VIABLE_USER_STORY_CODE, prefix: VIABLE_FEATURE_CODE_PREFIX,
})

/** `TASK-` + five uppercase characters, unique within the project. */
export const VIABLE_TASK_CODE: CodePolicy = Object.freeze({
  ...VIABLE_USER_STORY_CODE, prefix: VIABLE_TASK_CODE_PREFIX,
})

export const VIABLE_BUG_CODE: CodePolicy = Object.freeze({
  ...VIABLE_USER_STORY_CODE, prefix: VIABLE_BUG_CODE_PREFIX,
})

export const VIABLE_IMPROVEMENT_CODE: CodePolicy = Object.freeze({
  ...VIABLE_USER_STORY_CODE, prefix: VIABLE_IMPROVEMENT_CODE_PREFIX,
})

/** `FIX-` + five uppercase characters, unique within the project. */
export const VIABLE_BUGFIX_CODE: CodePolicy = Object.freeze({
  ...VIABLE_USER_STORY_CODE, prefix: VIABLE_BUGFIX_CODE_PREFIX,
})

export const VIABLE_REQUIREMENT_CODE: CodePolicy = Object.freeze({
  ...VIABLE_USER_STORY_CODE, prefix: VIABLE_REQUIREMENT_CODE_PREFIX,
})

/**
 * The sentence a landing story's narrative carries — what a person reading the board sees.
 *
 * The AUTHORITY is the card's `fields.landing` flag, never this text: the design and development
 * stages key on the flag, and a person may reword the narrative at any time. The sentence exists so
 * the board says in plain words why this story is different, and so the analyst and the designer,
 * who read the narrative, write a screen that continues what the guest started.
 *
 * A constant, byte for byte, because {@link hasLandingSentence} is how a resumed decision step
 * knows it already appended it.
 */
export const LANDING_USER_STORY_SENTENCE = 'A visitor can start this on the landing page without an account;'
  + ' after signing in they continue here with their choices carried over.'

import type { AreaKey } from '../areas/types.js'
import type { BotKitAction } from '../stack/consts.js'
import type { StatedRequirement } from '../ba/types.js'
import type { RecordInteractionPlan } from '../interaction/types.js'

import type { AccessList } from '../dev/types.js'
import type { UXTransition } from '../ux/types.js'

import { WorkcardActor, WorkcardAgentKind, type WorkcardLearnedKind } from './consts.js'
import type { JobTriggerOn } from './trigger/consts.js'
import type { WorkcardDesignCapabilities } from './capabilities/types.js'
import type { FlowContract } from './flow/types.js'

/**
 * One screen, as the design decided it.
 *
 * Every name here is ALLOCATED — through the project's name registry — rather than invented by
 * whoever writes the file later. That is the difference between a design and a wish: two runs days
 * apart address the same file because the design named it, not because they guessed alike.
 */
export interface WorkcardDesignScreen {
  /** The UX name, `{section}/{part}/{purpose}`. Not a path. */
  name: string
  /** The path-shaped stem the file and its aliases are derived from. */
  definition: string
  path: string
  /** The entrypoint alias. This is the key access rules and the navigation registry use. */
  alias: string
  url: string
  /** The AREA entrypoint this screen hangs under. Deterministic from the story's area. */
  parent: string
  /**
   * The top-menu group. ALWAYS the scaffold's reservation, never derived from `name`.
   *
   * The menu group is decided once, when the application is drawn, so a story's screens land in
   * the same section as the dashboard that links to them. A name-derived fallback puts them in a
   * group that dashboard is not in, and nothing fails.
   */
  section?: string
  /** True when the design adopted a file that already existed rather than naming a new one. */
  adopted: boolean
  specs: { ux: string, ui: string }
  /** Keys into `components`, in render order. */
  components: string[]
  /**
   * How the screen arranges its components, decided by the `composition` design step: one page, or
   * one TAB per heavy form. Absent on a design written before the step, and on a one-component screen.
   */
  composition?: WorkcardScreenComposition
  /**
   * The area this screen hangs under, by KEY — set only when it is not the story's own area (a
   * story reaching further areas). Absent: the story's `area`.
   */
  area?: AreaKey
  /**
   * The user stories of a combined run this piece serves, by code — the FIRST is its owner, in the order
   * the run implements them. Absent on every design of one story (a piece of a one-story run serves it).
   */
  units?: string[]
}

/** One tab of a tabbed screen: an id for the URL, a label a person reads, the components it holds. */
export interface WorkcardScreenTab {
  id: string
  label: string
  /** Keys into `WorkcardDesign.components`, in render order. */
  components: string[]
}

export interface WorkcardScreenComposition {
  kind: 'page' | 'tabs'
  /** The tabs, in order; empty for a page. */
  tabs: WorkcardScreenTab[]
  /** Components shown above the tabs on every tab — the ones that only display records. */
  shared: string[]
  /** What each component weighs, by its key — the facts the decision was taken from. */
  weights: Record<string, WorkcardComponentWeight>
}

/** `complex` — rows of fields the person adds and removes, or many inputs; `form` — a few fields and a submit; `display` — shows and opens records. */
export type WorkcardComponentWeight = 'complex' | 'form' | 'display'

export interface WorkcardDesignComponent {
  name: string
  definition: string
  path: string
  viewModelPath: string
  adopted: boolean
  /** The screen this component is rendered into. */
  screen: string
  entities: string[]
  specs: { ux: string, ui: string }
  /** The app whose web package holds this component; absent is `main`. */
  app?: string
  /**
   * The user stories of a combined run this piece serves, by code — the FIRST is its owner, in the order
   * the run implements them. Absent on every design of one story (a piece of a one-story run serves it).
   */
  units?: string[]
  // `outcome` is deliberately ABSENT. Where a successful submit returns the actor is read per call
  // from the live registry, because the registry gains this story's own screens as the run goes;
  // a value decided at design time returns the user to a placeholder.
}

export interface WorkcardDesignType {
  path: string
  entity: string
  purpose: string
  /** Which components need it — what makes the flat list re-groupable per entity. */
  components: string[]
  /**
   * The user stories of a combined run this piece serves, by code — the FIRST is its owner, in the order
   * the run implements them. Absent on every design of one story (a piece of a one-story run serves it).
   */
  units?: string[]
  /**
   * The attributes this story ADDS to a shared type — what the type catalogue grows by once the story is
   * built. Absent (every design written before it, and a story that adds none) adds nothing.
   */
  attributes?: WorkcardDesignTypeAttribute[]
}

/** One attribute a story adds to a shared type ({@link WorkcardDesignType.attributes}). */
export interface WorkcardDesignTypeAttribute {
  /** camelCase, English, ASCII. */
  name: string
  /**
   * The type catalogue's notation: a scalar (`string`, `number`, `boolean`, `date`), `list of <X>`, a closed
   * set written `one of a | b | c`, or the name of another catalogued type.
   */
  type: string
  /**
   * Whether a record must carry it; absent reads as optional. Named `mandatory`, not `required`: a model-facing
   * schema property named `required` is hidden by the OpenAI structured-output dialect.
   */
  mandatory?: boolean
  /** What it holds, in one sentence. */
  note?: string
}

export interface WorkcardDesignResource {
  path: string
  entity: string
  type: string
  alias: string
  purpose: string
  /**
   * The user stories of a combined run this piece serves, by code — the FIRST is its owner, in the order
   * the run implements them. Absent on every design of one story (a piece of a one-story run serves it).
   */
  units?: string[]
}

export interface WorkcardDesignModel {
  path: string
  entities: string[]
  /**
   * WRITE-BACK slot, filled by the implementation stage.
   *
   * `designSolution`'s only honest input is the type and resource CODE, which does not exist until
   * implementation has written it. Designing it earlier means designing it blind — against paths
   * with no content behind them — and the fixer then spends its budget on an API the coder never
   * saw declared. So it is designed late and recorded here, where a re-implementation reads it
   * back instead of paying for it again.
   */
  solution?: string
  /**
   * The structure part the model lives in, by name — a shared library or a library of the project's
   * structure that every consumer of the model (each api, worker and model using it) depends on.
   * Absent: the stock `backend`, where every model of a project without such parts lives. Written only
   * for another part, so every design of a project without a structure stays what it was.
   */
  part?: string
  /**
   * The user stories of a combined run this piece serves, by code — the FIRST is its owner, in the order
   * the run implements them. Absent on every design of one story (a piece of a one-story run serves it).
   */
  units?: string[]
}

export interface WorkcardDesignEndpoint {
  alias: string
  method: string
  path: string
  purpose: string
}

/**
 * One group of endpoints over one subject — its CRUDL operations, its ACTIONS, or both.
 *
 * An ACTION-ONLY group (actions, and no operation — writers record `operations: []`) needs no resource,
 * no persisted type and no CRUDL endpoint: it answers questions, builds reports or exports over records
 * the application keeps (its own, mount-served or adopted) or over none at all. Its `entity`, `type` and
 * `model` keep their meaning: the subject when there is one, the view it answers otherwise.
 */
export interface WorkcardDesignApi {
  path: string
  /**
   * The entity the group serves. An action-only group's: the SUBJECT entity its actions read when there
   * is one (`Account` for an export of accounts), else the entity of the view type they answer (`CrmAnswer`).
   */
  entity: string
  /**
   * The path of the type the group serves. An action-only group's: the subject type's when there is one
   * (persisted, mount-served or adopted), else the answered view type's.
   */
  type: string
  /**
   * The domain model module its handlers call — an action-only group's: the module its actions live in.
   * `''` until the implementation writes it back, for every group alike.
   */
  model: string
  endpoints: WorkcardDesignEndpoint[]
  /** Required operations; a read dependency does not acquire an unrelated management workflow. */
  operations?: WorkcardRecordOperation[]
  /**
   * The operations no CRUDL covers — asking a question over the records, a report, an export, a send.
   * Absent on every group designed before actions existed and on every CRUDL-only group, which read
   * exactly as before. Each action is one endpoint of the group, written back into `endpoints` like
   * any other. Read through `workcardActionHelper` (`actionsOf`, `isActionOnly`).
   */
  actions?: WorkcardDesignAction[]
  /** The app whose api package serves this group — one copy per touched app; absent is `main`. */
  app?: string
  /**
   * The user stories of a combined run this piece serves, by code — the FIRST is its owner, in the order
   * the run implements them. Absent on every design of one story (a piece of a one-story run serves it).
   */
  units?: string[]
}

export type WorkcardRecordOperation = 'list' | 'get' | 'create' | 'update' | 'remove'

/**
 * One ACTION of an endpoint group: an operation no CRUDL covers, served by one endpoint whose protocol
 * key is its `name` under the group (`appProtocols.api.crmAnswer.ask` — group `crmAnswer`, action `ask`).
 */
export interface WorkcardDesignAction {
  /** The action's key under its group's protocol, lowerCamelCase — `ask`, `export`, `buildReport`. English, ASCII. */
  name: string
  /** What it does, in one sentence, for the coder that writes its domain function and its handler. */
  purpose: string
  /** How it is called; absent is `POST`. */
  method?: WorkcardActionMethod
  /** The type name of what it takes — its body, a `GET`'s query; absent: nothing beyond the route's params. */
  input?: string
  /** The type name it answers with; absent: the group's `type`. */
  output?: string
  /**
   * Whether it reaches a model, and how: `call` — one bounded call on the request path through the
   * target's `lib/llm.ts` (`capabilities.model`); `job` — enqueued, the worker calls the model. Absent: no model.
   */
  model?: WorkcardActionModel
  /**
   * The capability need (`WorkcardCapabilityNeed.key`) whose INTERFACE this action serves to a client or
   * another system — an MCP endpoint, a webhook receiver, a feed. Its packages are read from that need's
   * grant when the action is implemented (the name may still be unknown at design time). Absent: an
   * action no such need asked for.
   */
  need?: string
}

// Kept as types: closed string unions.
/** How an action is called. */
export type WorkcardActionMethod = 'POST' | 'GET'

/** How an action reaches a model — see {@link WorkcardDesignAction.model}. */
export type WorkcardActionModel = 'call' | 'job'

export interface WorkcardDesignStore {
  path: string
  entity: string
  type: string
  api: string
  /** The app whose web package holds this store — one copy per touched app; absent is `main`. */
  app?: string
  /**
   * The user stories of a combined run this piece serves, by code — the FIRST is its owner, in the order
   * the run implements them. Absent on every design of one story (a piece of a one-story run serves it).
   */
  units?: string[]
}

/** What the design was written against, so a reader can tell whether it still applies. */
export interface WorkcardDesignProvenance {
  designedAt: string
  narrativeHash: string
  /** Specification + vision + design system, hashed together. */
  projectHash: string
  registryHash: string
  /**
   * Every path the design named, with the content hash it had at the time.
   *
   * An ARRAY, not a map: generated paths carry dots and slashes, and a Mongo key cannot hold them.
   * Advisory in any case — implementation ALWAYS re-reads a path and branches on what is there
   * now, so a tree that moved is a flipped branch rather than a crash.
   */
  paths: Array<{ path: string, hash: string }>
  /**
   * The digest of the story's stated requirements the design was written against
   * (`requirementsHelper.digest`). Absent on a design written without any — read as `''`.
   */
  requirementsHash?: string
  /**
   * The digest of what the apps were built under when the design was written (`appBlueprintsHelper.hashOf`
   * of the entries in force). Absent where nothing was — read as `''`. Another digest means the card is
   * designed again before it is built.
   */
  blueprintsHash?: string
}

/**
 * Everything a story WILL be, decided before any of it is written.
 *
 * The design stage writes no file into the target; the implementation stage writes nothing that is
 * not named here. That split is what makes a story re-implementable without re-designing it — and
 * what makes a design reviewable, amendable and reusable at all.
 */
export interface WorkcardDesign {
  /** Shared by scaffold, guided development and free flight. Absent on legacy designs. */
  interaction?: RecordInteractionPlan
  version: number
  code: string
  narrative: string
  /** The story's area, by KEY (the card's `area`) — a custom area of the project's map included. */
  area: AreaKey
  /** Further area keys the story reaches (the card's `areas`); absent or empty — its area alone. */
  areas?: AreaKey[]
  /**
   * What the scaffold reserved when it drew the application.
   *
   * Read once, at the first design step, and copied in. Implementation never re-reads the story
   * file: one reader, one moment, one answer — otherwise a re-develop can drift out of the menu
   * group its own dashboard sits in.
   */
  reserved: { section?: string, screen?: string }
  entities: Array<{ name: string, description: string, dir: string }>
  screens: WorkcardDesignScreen[]
  components: WorkcardDesignComponent[]
  types: WorkcardDesignType[]
  resources: WorkcardDesignResource[]
  models: WorkcardDesignModel[]
  api: WorkcardDesignApi[]
  stores: WorkcardDesignStore[]
  transitions: UXTransition[]
  /**
   * WRITE-BACK slot, filled by the implementation stage.
   *
   * The design cannot even claim the KEYS: `describeApiAccess` reads the generated alias tree and
   * the model answers with the alias strings as written there. What is designed early is the set
   * of endpoints and screens; what they are guarded by is decided against the code that exists.
   */
  access: { list: AccessList, resolvedAt: Record<string, string> }
  /**
   * What this story needs beyond a screen, an endpoint and a table.
   *
   * Optional, and read through {@link runtimeOf} everywhere: a design written before the gate
   * existed carries none, and "none" is both the safe reading and the true one.
   */
  runtime?: WorkcardDesignRuntime
  /**
   * What the card needs beyond its blueprint — read from its own words — and how each need is met: a
   * granted capability, an OwlMeans package or a vetted npm package, or a refusal.
   *
   * Optional, and read through `workcardCapabilitiesHelper.capabilitiesOf` everywhere: a design written
   * before the step carries none, which reads as "nothing beyond the blueprint".
   */
  capabilities?: WorkcardDesignCapabilities
  /**
   * The stated requirements this story must honour — its slice of the project's, plus the ones
   * quoted from a person's own story. Optional: a story without any carries none, and a design
   * written before requirements existed reads as "none".
   */
  requirements?: StatedRequirement[]
  /**
   * The user stories ONE combined run builds together (a spec's members), in the order it implements
   * them — each one's own narrative, area, reservation, interaction plan, requirements and transitions.
   * Present only on a run design: its `code` then names the container, its `narrative` joins the units',
   * and every piece names the units it serves (`units`). Absent on a design of one story — which is
   * every design a one-story run writes, and every member's own slice.
   */
  units?: WorkcardDesignUnit[]
  /**
   * What the development learned that the design did not say — deferred and retried pieces, undelivered
   * labels, smoke failures, type repairs, refused packages, deviations — appended by its alignment, oldest
   * first. Optional: a design never developed, or written before alignment existed, carries none.
   */
  learned?: WorkcardLearnedFact[]
  /**
   * The flow contract: each main-flow step with the seams it crosses, screen to resource, and the
   * criteria it proves. Optional: a design written before the `flow` step carries none, and
   * `WORKCARD_DESIGN_VERSION` stays as it is for it.
   */
  flow?: FlowContract
  provenance: WorkcardDesignProvenance
}

/** One fact a development learned about the card (`WorkcardDesign.learned`). */
export interface WorkcardLearnedFact {
  kind: WorkcardLearnedKind
  /** The fact, in plain words. */
  text: string
  /** The piece it concerns — a registry identity (`screen:orders-list`) or a path — when it concerns one. */
  piece?: string
  /** When it was learned (ISO 8601). */
  at?: string
}

/**
 * One user story of a combined run, as its run design holds it — what a one-story design keeps at its
 * top level. A member's own design (its slice) is cut from the run design with these fields restored.
 */
export interface WorkcardDesignUnit {
  /** The story's code — the target's vocabulary (registry, story file, placeholders). */
  code: string
  /** The story CARD's id — what the member's own design is written to. */
  cardId: string
  narrative: string
  /** The story's area, by key. */
  area: AreaKey
  /** Further area keys the story reaches; absent — its area alone. */
  areas?: AreaKey[]
  /** What the scaffold reserved for this story, read once at the run's first design step. */
  reserved: { section?: string, screen?: string }
  interaction?: RecordInteractionPlan
  requirements?: StatedRequirement[]
  /** How a person moves between this story's screens. */
  transitions?: UXTransition[]
  /** The landing story (its card's `landing` field). */
  landing?: boolean
  /**
   * Why the run dropped this story at design — a failure of its own, not of the run; absent for a
   * story the run builds. A dropped story owns no piece and gets no slice.
   */
  dropped?: string
}

/** Who wrote a design revision and why — recorded on the transition, never in the design. */
export interface WorkcardDesignPutOptions {
  runId?: string
  cause?: string
}

/**
 * How the implementation stage reaches the design, without knowing where it lives.
 *
 * A port rather than a resource for the usual reason: two questions is the whole of what an
 * implementation step needs, and a port that small is satisfiable by a planning facade, a file,
 * or a test. Both methods are addressed by a CARD id — the story card for a story design, the
 * project card for a scaffold plan — and the port decides which specification slot of that card
 * holds the payload. The code a design carries is the target's vocabulary; it never addresses a
 * record.
 */
export interface WorkcardDesignPort {
  /** The card's current design and its revision; `null` when none was written or its version differs. */
  current: (cardId: string) => Promise<{ revision: number, design: WorkcardDesign } | null>
  /** Write a design as the card's next revision and answer the revision number it received. */
  put: (cardId: string, design: WorkcardDesign, opts?: WorkcardDesignPutOptions) => Promise<number>
}

/** One queued unit of work. */
export interface WorkcardDesignJob {
  /** The queue it is enqueued onto. */
  queue: string
  /** The job name, which becomes the backend-only `job:<name>` protocol alias. */
  name: string
  /** The processor module, relative to the worker package's `src`. */
  path: string
  /** What it does, in one sentence, for the coder that writes the processor. */
  purpose: string
  /**
   * Why it may not run on the request path.
   *
   * Recorded because it is the thing a later run has to be able to disagree with. "It might be
   * slow" is not a reason; "it calls a model" and "it walks every row of a table the user owns"
   * are.
   */
  reason: string
  /**
   * Whether running it twice is safe, and how it was made so.
   *
   * A worker can die mid-job; the lock expires and the step re-runs. There is no way to make that
   * automatic, so the answer is written down where the processor's author has to read it.
   */
  idempotency: string
  /**
   * When the broker runs it on its own — a nightly report, a sweep every quarter hour. A scheduled
   * job has NO endpoint producer: its schedule is the producer, and its run carries no record id.
   * Optional: every job an endpoint enqueues carries none. Read through `jobScheduleHelper.scheduleOf`,
   * which answers only a valid one.
   */
  schedule?: WorkcardDesignJobSchedule
  /**
   * The committed RECORD write that starts it — where no endpoint of the application writes the record and
   * none can enqueue: a planning card, container or document the planning mount stores, or the target's own
   * record whose every write the job follows. Its producer is the target's producer chain for that
   * representation (`sources/backend/src/planning/producers.ts` for a planning record,
   * `sources/backend/src/lib/record-producers.ts` for an own record), which enqueues the job with the
   * written record's id. Optional: a job an endpoint enqueues or a schedule produces carries none. Read
   * through `jobTriggerHelper.triggerOf`, which answers only a valid one.
   */
  trigger?: WorkcardDesignJobTrigger
  /**
   * The structure's extra worker consuming the job's queue, by part name — derived from the queue
   * (the worker listing it), never asked. Absent: the stock `worker`, where every job of a project
   * without extra workers runs.
   */
  worker?: string
  /**
   * The user stories of a combined run this piece serves, by code — the FIRST is its owner, in the order
   * the run implements them. Absent on every design of one story (a piece of a one-story run serves it).
   */
  units?: string[]
}

/**
 * When the broker produces a job — the `@owlmeans/queue` `declareSchedule` fields the design decides
 * (`cron` is the declaration's `pattern`: a property named `pattern` is hidden from a model shown the
 * schema). Exactly one of `cron` and `every`; `tz` goes with `cron` and only with it.
 */
export interface WorkcardDesignJobSchedule {
  /** A five-field cron pattern (`minute hour day-of-month month day-of-week`), read in `tz` — `7 2 * * *`. */
  cron?: string
  /** Milliseconds between runs. */
  every?: number
  /** The IANA time zone `cron` is read in — the story's own, else `UTC`. */
  tz?: string
  /** Run once as soon as the schedule is created or changed, then follow the pattern. With `cron` only. */
  immediately?: boolean
}

/**
 * The record write that produces a job (`WorkcardDesignJob.trigger`): a record of `type` is created, moves
 * INTO `status`, or (a planning document) gets a new revision. Never a plain field update — a processor
 * writing its result back onto the record would start its own job again. It carries no representation: the
 * engine reads that from the type catalogue whenever it writes the producer, so a later rebind of the type
 * never leaves it stale.
 */
export interface WorkcardDesignJobTrigger {
  /**
   * The record type whose committed write starts it — a planning record's schema `app:<entity>`, as the
   * planning plugin declares it, or an own record's resource alias `<entity>`.
   */
  type: string
  /** Which write starts it. */
  on: JobTriggerOn
  /** The status key the record moves into — with `on: 'status'` only. */
  status?: string
}

/** An LLM agent or pipeline generated INTO the target. */
export interface WorkcardDesignAgent {
  /** Its alias in the target's own agent registry. */
  alias: string
  /** The module, relative to the shared backend package's `src`. */
  path: string
  /** What it is for. */
  purpose: string
  /** Which of the three shapes this is — a call, a pipeline, or a tool-using agent. */
  kind: WorkcardAgentKind
  /** The job that runs it — an agent is never invoked on the request path. */
  job?: string
  /**
   * The user stories of a combined run this piece serves, by code — the FIRST is its owner, in the order
   * the run implements them. Absent on every design of one story (a piece of a one-story run serves it).
   */
  units?: string[]
}

/**
 * The gate, as the design stage recorded it.
 *
 * Absent on a design written before this existed, and read as "none of it" everywhere — which is
 * both the safe answer and the true one for every story developed until now.
 */
export interface WorkcardDesignRuntime {
  actor: WorkcardActor
  /** Whether this story puts work on the queue at all. */
  worker: boolean
  jobs: WorkcardDesignJob[]
  agents: WorkcardDesignAgent[]
  /**
   * Whether this story's data belongs in the key/value store rather than in Postgres.
   *
   * Postgres is the default and being wrong with it is cheap. This is true only for data with an
   * expiry, a lock, a counter or a fan-out, and a bounded, namespaced key set.
   */
  kv: boolean
  /**
   * Which HUMAN story shows the progress of this story's queued work.
   *
   * An ephemeral actor cannot report to anybody: there is no screen it owns and no session it runs
   * in. A story that enqueues work therefore names the story whose screen carries the job feed, and
   * the permission to enqueue and to watch is granted to that area's role.
   */
  feedback?: string
  /**
   * The bot handlers this story writes — on a target whose blueprint has `capabilities.bot`.
   *
   * Optional, read through `workcardRuntimeHelper.botHandlersOf`: an absent block (every design written
   * before bots, and every story that reacts to no message) reads as no handlers.
   */
  bot?: { handlers: WorkcardDesignBotHandler[] }
}

// Kept as a type: a closed string union.
/**
 * Which inbound updates a bot handler acts on: those matching the product's OWN keyword-group records
 * (`keywords` — the handler loads the type named in `records` and matches the text against it), every
 * message (`all`), one `/command`, or those addressed to the bot (a DM, a mention, a reply to it).
 */
export type WorkcardDesignBotTrigger = 'keywords' | 'all' | 'command' | 'addressed'

/** One generated bot handler: `sources/backend/src/bot/handlers/<name>.ts`, listed in the barrel. */
export interface WorkcardDesignBotHandler {
  /** The handler's name — its file slug and the name it is registered under. */
  name: string
  /** What it does, in one sentence, for the coder that writes it. */
  purpose: string
  trigger: WorkcardDesignBotTrigger
  /** The command name, without the slash, when `trigger` is `command`. */
  command?: string
  /** The kit actions it carries out — the ones the project's bot kit offers. */
  actions: BotKitAction[]
  /** The alias of the generated agent it asks (an `ai-bot`). */
  agent?: string
  /**
   * The product record types it reads or writes: the keyword-group type a `keywords` handler matches
   * against, and the request record an `intake` bot writes.
   */
  records?: string[]
}

/** What the gate answers with — the model's half of {@link WorkcardDesignRuntime}. */
export interface RuntimeDecision {
  kv: boolean
  feedback: string
  jobs: WorkcardDesignJob[]
  agents: WorkcardDesignAgent[]
}

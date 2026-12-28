import type { ProjectArea } from '../areas/consts.js'
import type { ProjectTenancy } from '../areas/types.js'
import type { SubProject } from '../slot/consts.js'
import type { ViablePersona, ViableSkill } from '../skills/consts.js'
import type { TopologyDescriptor } from '../topology/types.js'
import type { AppMap } from '../topology/apps/types.js'
import type { StructureRef } from '../topology/structure/types.js'
import { StackPatchKind, LandingGatePreference } from './consts.js'
import type { CapabilityGrantKey } from './consts.js'
import type { AppBlueprintsRef } from './app-blueprints/types.js'

/**
 * A BLUEPRINT is everything that decides what kind of project the pipeline is building — the
 * language, the framework, the scaffolder, the seed files and the dependencies — as one named,
 * layered value carried on an execution.
 *
 * Before it, each of those was a constant somewhere: one template directory, one hardwired set of
 * five package names, one `VIABLE_SKILLS` catalogue, one `Libraries*` allow-list per area. Nothing
 * was wrong with any of them individually; what was wrong is that they could not be ANSWERED — a
 * helper could not ask "which stack am I generating for", because there was only ever one.
 *
 * Deliberately NOT called a preset: `presets/` in the agent library already means the LLM
 * model/provider configurations, and the two are asked at different moments about different
 * things.
 *
 * Five layers are REQUIRED and say what the project is built WITH; the sixth, `experience`, is
 * OPTIONAL and says what its product should do for the people using it. Optional because a
 * blueprint registered before the layer existed — or a patch serialized into a run row — must keep
 * resolving: every reader asks through a helper that answers the default for an absent layer
 * ({@link landingGatePreferenceOf}, `tenancyOf`).
 */
export interface Stack {
  id: string
  title: string
  technology: TechnologyLayer
  framework: FrameworkLayer
  template: TemplateLayer
  createApp: CreateAppLayer
  packages: PackagesLayer
  experience?: ExperienceLayer
}

/**
 * What the product should do for the people using it, independent of the stack it is built on.
 *
 * A layer of its own rather than a field of `packages`, because it changes no dependency, no
 * capability and no prompt a coder reads — it is asked by the analysis stage about the PRODUCT.
 */
export interface ExperienceLayer {
  landingGate: LandingGatePreference
  /**
   * Whether the product splits its audiences into tenant organizations.
   *
   * Written by resolution from {@link StackRef.tenancy} — the project's own decision — and by
   * no blueprint or case table, which cannot know it. Absent is a single-organization application;
   * always read through `tenancyOf`.
   */
  tenancy?: ProjectTenancy
  /**
   * The signed-in areas the initialization's coverage stories must reach — an area outside it gets
   * no coverage story. Absent is every signed-in area (user, admin, operator); a bot case narrows it
   * to the area that runs the bot and the admin area. Always read through the library's total
   * reader (`stackHelper.coverageAreasOf`), which also moves a bot's area with the tenancy.
   */
  coverage?: ProjectArea[]
}

/** Language and toolchain. Overrides everything below it. */
export interface TechnologyLayer {
  id: string
  language: string
  runtime: string
  /** Extensions a source file may carry, most specific first. Used by the location ladder. */
  extensions: string[]
  /** What a package's manifest must declare, per package kind. */
  buildScripts: Record<string, string>
  packageManager: string
}

/** Framework family — what the generated code is written AGAINST. */
export interface FrameworkLayer {
  id: string
  framework: string
  /** The arrangement a new project of this stack is created with. */
  topology: TopologyDescriptor
  /** The skills every prompt of this stack carries, before any per-helper persona. */
  skills: ViableSkill[]
}

/**
 * The seed: what is laid over the scaffolder's output, and what is then patched.
 *
 * `overlay` is a REFERENCE, never a path — the host resolves it, because the same blueprint is
 * read in an agent container, in a test and (eventually) from a published package, and a path
 * baked in here would be right in exactly one of them.
 */
export interface TemplateLayer {
  id: string
  overlay: string
  /**
   * Paths the scaffolder writes that this overlay SUPERSEDES — deleted after the overlay lands.
   *
   * Not tidiness. The two seeds are both complete, opinionated projects, and where they disagree
   * the loser's file does not become inert: it stays in the workspace, is compiled by `tsc`, and
   * imports packages the winner's manifest never declared. The scaffolder's Vite entry, its
   * `vite.config.ts` and its shell layout each name a dependency or an export the overlay's own
   * wiring does not have, and every one of them fails the type check of a project that is
   * otherwise perfectly correct.
   *
   * A directory takes its whole subtree. A path that is not there is a no-op, because the two
   * seeds move independently and an overlay must not break when the scaffolder stops shipping
   * something it used to supersede.
   */
  remove?: string[]
  /** Deterministic patches applied after the overlay, in order. */
  patches: StackPatchSpec[]
  /** Overlay subtrees that belong to one role only — the per-package half of a template. */
  perRole?: Partial<Record<SubProject, string>>
  /**
   * Case seed directories under the overlay's `.cases/`, copied over the staged tree in order.
   *
   * Names, never paths: the host resolves them against the overlay it resolved. A later seed wins
   * over an earlier one, so a variant lists its base seed first and itself after it.
   */
  seeds?: string[]
}

export interface StackPatchSpec {
  /** Target path, relative to the project root. */
  path: string
  kind: StackPatchKind
}

/** Which scaffolder runs first, and how. */
export interface CreateAppLayer {
  id: string
  /** The npm name, for the record. The template itself is always resolved as DATA. */
  package: string
  /** Scaffold the shell without the example/demo code. Always true for a generated target. */
  bare: boolean
  /** A reference the host resolves to the scaffolder's template directory. */
  template: string
}

/**
 * The dependency choices — and therefore the prompts and skills those choices imply.
 *
 * This is the layer that makes "postgres or mongo" a blueprint question rather than a hardwired
 * catalogue. `capabilities` is what a design stage gates on; `libraries` is what a coder prompt is
 * allowed to import; `skills` is what gets loaded on top of the stack's.
 */
export interface PackagesLayer {
  id: string
  capabilities: StackCapabilities
  /** Per-topic allow-lists, rendered verbatim into coder prompts. */
  libraries: Record<string, string[]>
  skills: ViableSkill[]
  /**
   * Skills added to ONE persona, rather than to every prompt of the blueprint.
   *
   * The additive twin of `skillsForStack` (in `@owlmeans/viable`), which subtracts. `skills`
   * above is what is true of the whole stack; this is what is true of one performer — the analyst
   * who has to know that a game brief is a core loop rather than a numbered flow, the architect who
   * has to know when a tool loop is warranted. Without it a case could only change what a CODER is
   * told, and a case changes the product analysis first.
   */
  personaSkills?: Partial<Record<ViablePersona, ViableSkill[]>>
  /** Extra dependencies a role's manifest carries, beyond what the overlay ships. */
  deps?: Partial<Record<SubProject, Record<string, string>>>
}

/**
 * What a target of this blueprint is ABLE to do — read by the design stage before it decides
 * whether a story needs any of it.
 *
 * A capability being on never means a story uses it. It means the question may be asked.
 */
export interface StackCapabilities {
  /** Relational persistence — the default resource kind. */
  postgres: boolean
  /** A pod-local key/value store: TTL, locks, counters, fan-out. */
  kv: boolean
  /** A broker, and therefore the possibility of work off the request path. */
  queue: boolean
  /** A separate process consuming that broker. */
  worker: boolean
  /**
   * LLM agents and pipelines generated INTO the target — tool loops, always run from a job. Implies a
   * model: whether the application can reach one at all is `model || agents`.
   */
  agents: boolean
  /**
   * The application may make ONE bounded model call through its `lib/llm.ts` — one prompt, one answer,
   * on the request path or from a job: a question answered over its records, a draft, a report. No tool
   * loop, no pipeline (those are `agents`). Optional — absent reads as off, so every blueprint and case
   * defined before it stays as is; a project gains it by a grant (`StackRef.grants`), never by a case.
   */
  model?: boolean
  /** Request-body validation from generated AJV schemas. */
  validation: boolean
  /**
   * The marketing-consent ledger (`@owlmeans/marketing-consent` + `@owlmeans/web-marketing-consent`
   * + `@owlmeans/server-marketing-consent` + a database extension) — the post-sign-in consent step,
   * the settings control, and the server-side `isGranted` checks a story's sends and shares must
   * honor. Required on every case today: a target that sends marketing communications, profiles
   * behaviour, shares data with partners or loads a tracker needs this regardless of what kind of
   * product it is: the case only decides HOW the target uses what the capability turns on, never
   * whether the capability itself is reachable.
   */
  marketingConsent: boolean
  /**
   * A chat bot inside a messaging platform (`@owlmeans/bot` + `@owlmeans/server-bot` +
   * `@owlmeans/web-bot` + a database extension): connections, the hook, the worker's receivers and
   * the activity log; keyword groups are the product's own generated records. Optional — absent
   * reads as off, so every case defined before it stays as is; the bot cases turn it on, any other
   * project gains it by the `bot` grant.
   */
  bot?: boolean
  /**
   * Uploaded files the app keeps (`@owlmeans/server-upload` into `@owlmeans/storage-resource`).
   * Optional — absent reads as off; a project gains it by the `files` grant, never by a case.
   */
  files?: boolean
  /**
   * Calls into an external system on a person's behalf, signed in through OAuth. Optional — absent
   * reads as off; a project gains it by the `integration` grant.
   */
  integration?: boolean
  /**
   * The app's API accepts a program's own token (`@owlmeans/server-auth-token`). Optional — absent
   * reads as off; a project gains it by the `machine-auth` grant.
   */
  machineAuth?: boolean
  /**
   * A document published at a fixed public address (`@owlmeans/static-resource`). Optional — absent
   * reads as off; a project gains it by the `public-document` grant.
   */
  publicDocument?: boolean
  /**
   * Taking money (`@owlmeans/server-payment` with a paygate provider). Optional — absent reads as off;
   * a project gains it by the `payment` grant.
   */
  payment?: boolean
  /**
   * Records of work moved through statuses (`@owlmeans/planning` + `@owlmeans/server-planning` +
   * `@owlmeans/client-planning` + a database extension): the planning mount and a starter kit of card types
   * and flows. Optional — absent reads as off, so every case defined before it stays as is; the
   * work-management cases turn it on, any other project gains it by the `planning` grant.
   */
  planning?: boolean
  /**
   * The text of document files read and PDF files written (`@owlmeans/document-text`, `pdf-lib`). Optional —
   * absent reads as off; a project gains it by the `documents` grant.
   */
  documents?: boolean
  /**
   * Sound, video and picture files worked on (the runtime's `ffmpeg`, `jimp`, `music-metadata`). Optional — absent
   * reads as off; a project gains it by the `media` grant.
   */
  media?: boolean
}

// Kept as types: mapped types over the blueprint's keys.
/**
 * One layer's part of a {@link StackPatch}, as the merge reads it: a plain object is partial all
 * the way down, an array or a scalar replaces the resolved value whole.
 */
export type StackLayerPatch<T> = {
  [K in keyof T]?: NonNullable<T[K]> extends readonly unknown[] ? T[K]
    : NonNullable<T[K]> extends object ? StackLayerPatch<NonNullable<T[K]>> : T[K]
}

/** A partial override of a blueprint, deep-merged over the resolved value. */
export type StackPatch = {
  [K in keyof Stack]?: Stack[K] extends string ? Stack[K] : StackLayerPatch<Stack[K]>
}

/**
 * What an EXECUTION carries — an id and an override patch, never the resolved blueprint.
 *
 * An execution state is serialized into a pipeline run row at every step boundary, and that row
 * holds keys, never artifacts. A resolved blueprint is an artifact: it embeds a whole topology, a
 * patch list and two skill sets, and it is reconstructible from these two fields at any time.
 */
export interface StackRef {
  id: string
  /**
   * WHICH KIND of product is being built on that blueprint — the case.
   *
   * A key like the id beside it, resolved into a patch on demand, so a run row still holds no
   * artifact and a case the platform has since corrected reaches a resumed run. Absent applies no
   * patch at all: every project created before cases existed keeps exactly the blueprint it had,
   * which is the only reading that cannot silently take a capability away from a live project.
   */
  case?: string
  /**
   * Whether the product splits its audiences into tenant organizations — the project card's
   * decision, resolved into `experience.tenancy`.
   *
   * Flags rather than a key, because the decision is the project's own and no table could hold it;
   * two booleans are still no artifact. Absent, or both false, applies nothing, so a run row of a
   * project nobody decided for serializes exactly as it did before tenancy existed.
   */
  tenancy?: ProjectTenancy
  /**
   * The project's app map — the project card's decision (`fields.apps`), resolved after tenancy and
   * before the overrides into the blueprint's topology.
   *
   * A small record like the tenancy flags beside it, never an artifact. Absent is one app, `main`,
   * over the four standard areas (`appMapHelper.legacy()`): every project created before apps existed
   * serializes exactly as it did, and paths come from this map rather than from a cached record.
   */
  apps?: AppMap
  /**
   * The project's structure, keys only — the project card's decision (`fields.structure`), resolved
   * after the app map and before the overrides into the blueprint's topology
   * (`projectStructureHelper.topologyOf`).
   *
   * Present only for a structure the app map does not derive (a library, a shared library, an api or
   * a web of its own, an extra worker); absent, the app map says it all, and a run row of every
   * project created before structures existed serializes exactly as it did.
   */
  structure?: StructureRef
  /**
   * The capabilities the project was granted beyond its blueprint, keys only — the project card's
   * `fields.capabilities.grants`, joined by a run with what its own design granted.
   *
   * Keys like the case beside them, resolved on demand by the library's grant table (`applyGrant` in
   * `@owlmeans/viable`), which UNIONS each key's flags, dependencies and skills into the resolved stack
   * and never replaces what the blueprint or its case set. Absent or empty applies nothing: a run row of
   * every project granted nothing serializes exactly as it did before grants existed.
   */
  grants?: CapabilityGrantKey[]
  /**
   * What single apps are built under beside the project's blueprint, keys only: an app's own blueprint and
   * its secondary ones (`appBlueprintsHelper.refOf` of the entries in force for the run — the card's, its
   * containers', the project's). An app it does not name works under {@link StackRef.case}.
   *
   * Absent for every project without one, whose run row serializes exactly as before. An EMPTY list is said
   * on purpose: a card that takes back what its project gives.
   */
  appBlueprints?: AppBlueprintsRef[]
  /**
   * The PROJECT's blueprint, present only where {@link StackRef.case} is one app's own instead — a run
   * narrowed to that app. Absent, `case` is the project's.
   */
  projectCase?: string
  overrides?: StackPatch
}

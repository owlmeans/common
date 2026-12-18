import type { UserStory } from '../../ba/types.js'
import type { DesignStaleness } from '../consts.js'
import type { AppMap } from '../../topology/apps/types.js'
import type { WorkcardDesign } from '../types.js'

/** Reading, digesting, hashing and amending a story's design record. */
export interface WorkcardDesignHelper {
  /**
   * The in-memory aggregate the coders take, derived from the design ALONE.
   *
   * Derived rather than stored, and derived HERE rather than at the platform: the aggregate is what
   * every generation helper reads, and a second place that assembles it is a second place that can
   * assemble it differently. The `code` in particular is load-bearing - the scaffold stamps every
   * placeholder it draws with it, so a run keyed by anything else cannot recognise its own
   * reservation.
   *
   * For a context with no card behind it. Where a story card exists, `userStoryOf(card, design)` is
   * the reader: the card wins on the narrative, code, area and actor, which a person may have
   * changed since the design was written.
   */
  userStoryOfDesign: (design: WorkcardDesign) => UserStory
  /** Screen name to component names - the shape every UX and UI prompt takes. */
  screenMapOf: (design: WorkcardDesign) => Record<string, string[]>
  /** Every path the design names, in the order the implementation stage visits them. */
  designPaths: (design: WorkcardDesign) => string[]
  /**
   * How far the world has moved since the design was written.
   *
   * Ordered by severity, and each answer has one correct reaction: a version mismatch REFUSES, a
   * changed narrative re-designs, a changed project warns and continues, a moved tree re-runs only
   * the stages that read the tree. Collapsing them into a boolean would make every one of those the
   * most expensive of the four.
   *
   * A changed set of stated requirements (`requirementsHash`, absent read as `''` on both sides)
   * answers `Narrative` too — checked right after the narrative itself.
   */
  designStaleness: (
    design: WorkcardDesign,
    now: { narrativeHash: string, projectHash: string, registryHash: string, requirementsHash?: string },
  ) => DesignStaleness
  /**
   * A stable, dependency-free hash of arbitrary text.
   *
   * FNV-1a, because what is being detected is "did this change", not "is this authentic" - and a
   * design record must be readable by a browser bundle, a worker and a test with no crypto import
   * between them.
   */
  designHash: (...parts: Array<string | undefined>) => string
  /** An empty design, so every stage can fill its own slice without inventing the shape. */
  emptyWorkcardDesign: (
    input: Pick<WorkcardDesign, 'code' | 'narrative' | 'area'> & Partial<WorkcardDesign>,
  ) => WorkcardDesign
  /**
   * The design, small enough to hand a model, complete enough to act on.
   *
   * What a free-flight agent needs is names and counts: which screens exist, what is on them, which
   * types and endpoints the story implies. The UX and UI prose is the bulk of a design and none of
   * it helps an agent decide what to do next, so it is deliberately left out.
   */
  designDigest: (design: WorkcardDesign) => string
  /**
   * Apply a patch to a design, refusing anything that would rename an allocated artifact.
   *
   * A path or an alias is registry-owned. Changing one behind the registry's back leaves two
   * spellings of the same thing in a project, and no number of fix attempts repairs that — the
   * compiler sees a missing module and the fixer, reasonably, renames the reference to match
   * whichever spelling it found first.
   *
   * Returns the reason as a STRING when it refuses, so a model can read it and take the other route.
   */
  amendWorkcardDesign: (design: WorkcardDesign, patch: Record<string, unknown>) => WorkcardDesign | string
  /**
   * A deterministic check of a PERSON's edit of a whole design — what an API process runs before the write,
   * without loading the engine.
   *
   * The edited body must pass the design schema, keep its `version` and `code`, name every path once, and
   * leave no NEW dangling reference: a component's screen, a screen's component, an entity a component, type,
   * resource, model, endpoint group or store names, an area the project's map does not know (the design's,
   * a screen's) and an app it does not serve (a component's, an endpoint group's, a store's). A reference
   * that already dangled before the edit is not the person's doing and passes. On a card with built code
   * (`built`) every path the design named stays named — a rename strands the code written under it.
   */
  validateEdit: (before: WorkcardDesign, after: unknown, options?: WorkcardDesignEditOptions) => WorkcardDesignEditCheck
}

/** A person's edit of a whole design, checked without the engine. */
export interface WorkcardDesignEditHelper {
  /** See `WorkcardDesignHelper.validateEdit`. */
  validate: (before: WorkcardDesign, after: unknown, options?: WorkcardDesignEditOptions) => WorkcardDesignEditCheck
}

/** What a person's edit of a design is checked against. */
export interface WorkcardDesignEditOptions {
  /** The project's app map (`fields.apps`); absent is the legacy one app over the four standard areas. */
  apps?: AppMap | null
  /** The card has built code behind it: a path the design names may not be renamed or dropped. */
  built?: boolean
}

/** The verdict on a person's edit of a design (`WorkcardDesignHelper.validateEdit`). */
export interface WorkcardDesignEditCheck {
  /**
   * Why the edit is refused, each a short code: `body` (not a design object), `schema:<ajv text>`, `version`,
   * `code`, `path-duplicate:<path>`, `path-renamed:<path>`, `ref:<kind>:<value>` (a reference the edit left
   * dangling — a screen, component, entity, area or app). Empty when the edit is valid.
   */
  problems: string[]
  /** Every text the edit added or changed — what moderation judges. */
  texts: string[]
}

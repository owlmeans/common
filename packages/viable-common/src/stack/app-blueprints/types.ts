import type { APP_BLUEPRINTS_SOURCES } from './consts.js'

/**
 * One blueprint with its case, by key — the registry's words, as in `CatalogueChoice`: `blueprint` the
 * kind of product (a run row's `StackRef.case`), `case` its sub-kind (a work kind, a game kind or a bot kit).
 */
export interface BlueprintPick {
  blueprint: string
  case?: string
  /** A bot blueprint's platform ids. */
  botPlatforms?: string[]
}

/** What one app of a project is built under, keys only — what an execution carries. */
export interface AppBlueprintsRef {
  /** The app's name in the project's app map. */
  app: string
  /** The app's OWN blueprint, in place of the project's. Absent: the project's. */
  own?: BlueprintPick | null
  /** Secondary blueprints: extra advice, never installed. */
  extra?: BlueprintPick[] | null
}

// Kept as a type: indexed access over the const list.
export type AppBlueprintsBy = typeof APP_BLUEPRINTS_SOURCES[number]

/**
 * One app's entry on a preliminary record, a project card or a work card.
 *
 * An entry with neither `own` nor `extra` is a decision too: the app works under the project's blueprint
 * alone, whatever an outer level says.
 */
export interface AppBlueprintsEntry extends AppBlueprintsRef {
  by: AppBlueprintsBy
  /** Why, in one or two sentences — the person's words or the area's purpose it rests on. */
  why?: string | null
  /** When it was decided, an ISO time. */
  at?: string | null
}

/** One level's entries — a card's, a container's or the project's; absent decides nothing. */
export interface AppBlueprintsLevel {
  appBlueprints?: AppBlueprintsEntry[] | null
}

export interface AppBlueprintsHelper {
  entryOf: <T extends AppBlueprintsRef>(entries: readonly T[] | null | undefined, app: string) => T | undefined
  /** Whether two picks name the same blueprint and case (a bot's platforms aside). */
  samePick: (one?: BlueprintPick | null, other?: BlueprintPick | null) => boolean
  /**
   * Whether an app's own pick is what the project is anyway. A bot in a messenger the project's bot does not run in is
   * another bot, whatever its case; one naming no messenger, or some of the project's, is the project's.
   */
  isProjects: (own?: BlueprintPick | null, project?: BlueprintPick | null) => boolean
  /** Whether an entry changes anything for its app. */
  isEmpty: (entry: AppBlueprintsRef) => boolean
  /**
   * The entries in force, levels given nearest first (the card, its container, the outer one, the
   * project): for each app the first level naming it wins as a WHOLE. Sorted by app.
   */
  inForce: (levels: ReadonlyArray<AppBlueprintsLevel | null | undefined>) => AppBlueprintsEntry[]
  /** Entries as an execution carries them: keys only, the empty ones left out, sorted by app. */
  refOf: (entries?: readonly AppBlueprintsRef[] | null) => AppBlueprintsRef[]
  /**
   * Entries that hold by themselves: one per app, only for `apps` when given, secondary picks unique,
   * never the app's own (or the `project`'s where it has none), at most `APP_BLUEPRINTS_EXTRA_MAX`; an own
   * pick that is the `project`'s (`isProjects`) is no own pick.
   */
  normalize: <T extends AppBlueprintsRef>(
    entries: readonly T[] | null | undefined, opts?: { apps?: readonly string[], project?: BlueprintPick | null }
  ) => T[]
  /** The entries after an app was renamed, or removed (`to` absent). */
  rename: <T extends AppBlueprintsRef>(entries: readonly T[], from: string, to?: string) => T[]
  /** A stable digest of what the entries decide (never who or why); `''` for nothing — see the design's provenance. */
  hashOf: (entries?: readonly AppBlueprintsRef[] | null) => string
}

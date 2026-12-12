import type { ProjectArea } from './consts.js'

// Kept as a type: a primitive alias.
/**
 * How every story, design, screen, plan entry, registry row and navigation line REFERENCES an area:
 * its key, a kebab-case slug ({@link AREA_KEY_PATTERN}) — never the kind.
 *
 * The four standard areas are keyed by their kind's word (`guest`, `user`, `admin`, `operator`), so a
 * record written before custom areas existed (`area: 'user'`) is a valid key unchanged. A custom area —
 * only ever on an explicit request — carries its own key and one of the four kinds. Where a rule needs
 * the KIND (access, surface, analysis, scaffold defaults) it is read from the project's app map:
 * `appMapHelper.kindOf(map, key)`.
 */
export type AreaKey = string

/**
 * A user story as the analysis stage produces it: the narrative, plus the area whose
 * audience acts in it.
 *
 * The area is structured data rather than a phrase inside the sentence because everything
 * downstream keys off it — which entrypoint the story's screens hang under, what access they
 * inherit, and which URL the preview opens when the story is done. It is the area's KEY: one of the
 * four standard keys, or a custom area of the project's map.
 */
export interface WorkcardDraft {
  story: string
  area: AreaKey
}

/**
 * One area of a project: which kind of audience it is, and where it lives inside its app.
 *
 * `kind` is the closed {@link ProjectArea} — access, surface and every analysis rule key off it — and
 * `key` names the instance. `segment` is the area's path segment inside its app's router; the app's
 * HOME area is served at the app's root whatever its segment says, so the guest area carries `''`.
 */
export interface AreaDescriptor {
  key: AreaKey
  kind: ProjectArea
  /** One lower-case path segment, or `''` (only meaningful for an app's home area). */
  segment: string
  /** What a person reads for the area; absent reads as {@link AREA_DEFAULT_LABELS} of its kind. */
  label?: string
  /**
   * The marker permission a signed-in custom area demands (`project--<key>`), declared on the
   * project's client and granted by the owner. Absent: the kind's own gate alone.
   */
  marker?: string
  /**
   * Whether this area's people act inside tenant organizations, beside the project's per-kind flag
   * ({@link ProjectTenancy}). Only `false` means anything: it switches tenancy OFF for this one area
   * inside a kind whose flag is on (`tenancyHelper.tenantedAreaOf`); `true` never switches it on.
   * Absent everywhere ⇒ every area of a kind follows its flag, as before. Never on a guest or an
   * admin area.
   */
  tenanted?: boolean
}

/**
 * One line of the generated application's navigation.
 *
 * A screen reaches the menus through exactly one of these. `section` groups entries into the
 * top menu; it is a label, never a URL segment — the address of a screen is its entrypoint
 * path and nothing else.
 */
export interface NavEntry {
  /** The area the entry belongs to, by key. */
  area: AreaKey
  section: string
  /** The screen's `app.web.*` alias. */
  alias: string
  label: string
}

/**
 * Whether a generated application splits its audiences into tenant ORGANIZATIONS.
 *
 * Two flags rather than one, because the two audiences split independently: one back office can
 * serve end users who each belong to their own company (`users` only), every reseller can run its
 * own staff over one shared public (`operators` only), and a B2B tool usually does both. An
 * organization is an IAM-managed tenant — never a table the target keeps for itself.
 *
 * Both false is today's application: one organization, the project owner's, that every person acts in.
 */
export interface ProjectTenancy {
  /** The staff of the back office are split into tenant organizations. */
  operators: boolean
  /** The end users of the front office are distributed across tenant organizations. */
  users: boolean
}

/**
 * A tenancy decision as the project card records it (`fields.tenancy`).
 *
 * The flags plus where they came from. `quotes` are the requester's OWN sentences, verbatim — the
 * evidence a later reader (a person reviewing the board, a run asked to reconsider) checks the
 * decision against, which a paraphrase would quietly replace with the model's reading of it.
 * `by` says whether a model inferred it or the owner set it; `at` is when, an ISO timestamp.
 */
export interface ViableTenancyDecision extends ProjectTenancy {
  quotes?: { operators?: string; users?: string }
  by: 'model' | 'owner'
  at: string
  /**
   * What a CONVERTED project's origin called its tenant — present only on a conversion whose
   * original split its people into tenants (a team, a workspace, an account) and only while a flag
   * is on. The quotes then come from the origin's own texts rather than from a prompt.
   */
  origin?: OriginTenancyFacts
}

/**
 * The origin's tenant, compacted to the words generation is held to.
 *
 * The record of a converted project's tenancy (`docs/conversion/tenancy.md`) is a map with proofs;
 * this is the part every later run needs without reading a file: what the original called its
 * tenant, the fields it keyed records by, and the records it kept people in. Carried on the project
 * card (`fields.tenancy.origin`) and, from there, on every execution of the project
 * (`ExecutionState.originTenancy`), so a fresh, resumed, free-flight or story-format run holds the
 * same facts.
 */
export interface OriginTenancyFacts {
  /** The word the origin's people saw for their tenant — `team`, `workspace`, `account`. */
  label: string
  /** The fields the origin keyed every tenant record by — `teamId`. The ORGANIZATION key now. */
  keys: string[]
  /** The origin's records of people inside a tenant — its membership and invitation models. */
  people: string[]
}

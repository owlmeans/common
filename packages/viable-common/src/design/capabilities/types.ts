import type { CapabilityGrantKey } from '../../stack/consts.js'

// Kept as types: closed string unions.
/**
 * What a card needs beyond its blueprint: one of the grantable capabilities, or a `library` — a package
 * no grant covers (a mail provider, a calendar, an MCP server), found among the OwlMeans packages or,
 * vetted, on npm.
 */
export type WorkcardCapabilityKind = `${CapabilityGrantKey}` | 'library'

/** The package a piece using a capability lives in — a v2 target's role, `frontend` never. */
export type WorkcardCapabilitySide = 'common' | 'backend' | 'api' | 'web' | 'worker'

/**
 * Where a grant comes from: the library's grant table, a published OwlMeans package, a vetted npm package, or the
 * application's own code (`own-code` — no package: the card writes it).
 */
export type WorkcardCapabilitySource = 'stack' | 'owlmeans' | 'npm' | 'own-code'

/**
 * How far a grant got: `planned` — decided, not installed yet; `researching` — an npm package is being
 * looked for; `installed` — its packages are in the manifests; `blocked` — the need is open: nothing
 * met it yet (no package fits, an install failed, research did not settle), so it is a gap and a
 * question to the person, never a silent drop (`reason` says what stopped it); `refused` — nothing safe
 * fits (`reason` says why), and the piece answers a clear refusal instead of a fake. A writer of the
 * new engine records `refused` only for a person's acceptance of the refusal; every other open need is
 * `blocked`.
 */
export type WorkcardCapabilityStatus = 'planned' | 'researching' | 'installed' | 'blocked' | 'refused'

/**
 * One thing a card needs that its blueprint does not provide, read from the card's OWN words.
 *
 * Settled by code, never taken from a model as is: the `quote` must be found in the card's narrative
 * or its stated requirements and a need the stack already covers is dropped. No count bounds the
 * needs: a card holds as many as its words state (`WORKCARD_CAPABILITY_NEEDS_MAX` is no longer applied).
 */
export interface WorkcardCapabilityNeed {
  /** The need's key, unique in the design — what a grant names in `need`. English, ASCII, kebab-case. */
  key: string
  kind: WorkcardCapabilityKind
  /** The card's own words the need was read from, verbatim. */
  quote: string
  /** What the capability is for, in one sentence, for the coder that writes the piece. */
  purpose: string
  /** The package the piece using it lives in. */
  side: WorkcardCapabilitySide
  /**
   * The outside system an `integration` need signs in to, by its name in the card's or a requirement's words.
   * Absent on every other kind, and on a design written before the field.
   */
  system?: string
  /**
   * The user stories of a combined run this need serves, by code — the FIRST is its owner. Absent on
   * every design of one story.
   */
  units?: string[]
  /** The flow steps that need it, by hop (`F1#2`). Absent on a need no step names, and on a design written before the field. */
  hops?: string[]
  /** The criteria that depend on it, by id — what stays unmet while the need is open. Absent as `hops` is. */
  criteria?: string[]
}

/** One package a grant installs. */
export interface WorkcardCapabilityPackage {
  name: string
  /** The exact version pinned — every npm package a grant installs is pinned exactly. */
  version?: string
  /** The range written — a stack dependency or an OwlMeans package on the tree's own line. */
  range?: string
  side: WorkcardCapabilitySide
  /** The skill that teaches it: an OwlMeans package skill's name, or a written skill's path in the tree. */
  skill?: string
}

/** How one need is met — or why it is not. */
export interface WorkcardCapabilityGrant {
  /** The {@link WorkcardCapabilityNeed.key} it answers. */
  need: string
  source: WorkcardCapabilitySource
  /** The capability granted — a `stack` grant's key; absent for a package of its own and for own code. */
  capability?: CapabilityGrantKey
  /** Empty for an `own-code` grant. */
  packages: WorkcardCapabilityPackage[]
  status: WorkcardCapabilityStatus
  /** Why it was refused, or what the research found — one sentence. */
  reason?: string
}

/**
 * What a card needs beyond its blueprint and how each need is met — the design's `capabilities`.
 *
 * Optional on a design and read through {@link WorkcardCapabilitiesHelper.capabilitiesOf}: a design
 * written before the step carries none, and "none" is both the safe reading and the true one.
 */
export interface WorkcardDesignCapabilities {
  needs: WorkcardCapabilityNeed[]
  grants: WorkcardCapabilityGrant[]
}

/** A design's capability needs and grants, read total over a design that predates them. */
export interface WorkcardCapabilitiesHelper {
  /** The design's capabilities; `NO_CAPABILITIES` (frozen) for no design, no field or `null`. */
  capabilitiesOf: (design?: { capabilities?: WorkcardDesignCapabilities | null } | null) => WorkcardDesignCapabilities
  /**
   * The capability keys the design's grants carry whose status is one of `statuses` (default:
   * `planned` and `installed` — `WORKCARD_CAPABILITY_GRANTED`), unique, in {@link CapabilityGrantKey}
   * order — the same list for the same grants, whatever order a writer recorded them in.
   */
  grantKeysOf: (
    design?: { capabilities?: WorkcardDesignCapabilities | null } | null, statuses?: readonly WorkcardCapabilityStatus[],
  ) => CapabilityGrantKey[]
  /**
   * The needs nothing meets: at least one grant recorded for it and every one `refused` — what the
   * card's `CAPABILITY NOT AVAILABLE` warning names. A need with a grant still `planned`, `researching`
   * or `installed`, or with no grant yet, is not refused.
   */
  refusedNeedsOf: (design?: { capabilities?: WorkcardDesignCapabilities | null } | null) => WorkcardCapabilityNeed[]
  /**
   * The open needs: at least one grant recorded for it is `blocked` and none is `planned` or `installed`
   * — what becomes a gap and a question to the person. A need some grant meets, a need with no `blocked`
   * grant (still `researching`, or `refused` because the person accepted that) and a need with no grant
   * yet are not blocked.
   */
  blockedNeedsOf: (design?: { capabilities?: WorkcardDesignCapabilities | null } | null) => WorkcardCapabilityNeed[]
  /**
   * The union of grant key lists as ONE canonical list — unique, in {@link CapabilityGrantKey} order, a
   * value no key names dropped (lists read from a stored card are untrusted). What `StackRef.grants` is
   * built from, so two runs over the same grants serialize the same row.
   */
  unionGrantKeys: (...lists: Array<readonly unknown[] | null | undefined>) => CapabilityGrantKey[]
}

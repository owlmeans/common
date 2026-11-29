/**
 * The card-warning labels that mean a feature the card asks for was NOT delivered — a run that ends
 * `completed` with one of them built less than the card says, so a container's re-run builds that member
 * again like a failed one (`workRerunHelper.isUndelivered`).
 *
 * The exact spellings the engine's warning carries — an uppercase finding label as each sentence
 * starts, or a lowercase class label of the warning's summary (`<label>: <n> — <places>`); matched in
 * `fields.warning` case-insensitively. Every other warning class is a defect of what WAS delivered.
 */
export enum WorkcardUndeliveredLabel {
  /** An endpoint the card's screens call that no handler answers — every call answers 404. */
  EndpointNeverBound = 'ENDPOINT NEVER BOUND',
  /**
   * The summary class over endpoints bound never OR twice. Undelivered unless the same warning shows each
   * endpoint it names bound twice (`WORKCARD_BOUND_TWICE_LABEL`): an endpoint answered by two handlers
   * is delivered, merely bound once too often.
   */
  EndpointsNotBoundOnce = 'endpoints not bound exactly once',
  /** Model work the card asks for that nothing on a person's path reaches. */
  ModelNeverReached = 'MODEL NEVER REACHED',
  /** A capability the card needs that no grant could provide — the piece answers a refusal. */
  CapabilityNotAvailable = 'CAPABILITY NOT AVAILABLE',
  /** A package the requester named that could not be installed. */
  RequestedPackageNotInstalled = 'REQUESTED PACKAGE NOT INSTALLED',
  /**
   * A capability granted to the card and INSTALLED whose packages no source of the tree imports — the
   * package sits in a manifest and nothing serves the feature it was granted for.
   */
  CapabilityNotUsed = 'CAPABILITY NOT USED',
}

/** Every {@link WorkcardUndeliveredLabel}, in the order a reading reports them. */
export const WORKCARD_UNDELIVERED_LABELS: readonly WorkcardUndeliveredLabel[] = Object.freeze(Object.values(WorkcardUndeliveredLabel))

/** The finding label of an endpoint bound more than once — delivered, never undelivered. */
export const WORKCARD_BOUND_TWICE_LABEL = 'ENDPOINT BOUND TWICE'

/** The most labels a card's `fields.undelivered` keeps. */
export const WORKCARD_UNDELIVERED_MAX = 16

/** The longest label a card's `fields.undelivered` keeps. */
export const WORKCARD_UNDELIVERED_LABEL_MAX = 64

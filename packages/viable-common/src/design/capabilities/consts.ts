import { CapabilityGrantKey } from '../../stack/consts.js'
import type {
  WorkcardCapabilityGrant, WorkcardCapabilityKind, WorkcardCapabilityNeed, WorkcardCapabilitySide,
  WorkcardCapabilitySource, WorkcardCapabilityStatus, WorkcardDesignCapabilities,
} from './types.js'

/**
 * What a design carries when nobody asked what the card needs beyond its blueprint — and when the
 * answer was "nothing". Frozen, arrays included: it is handed to every reader of an older design.
 */
export const NO_CAPABILITIES: WorkcardDesignCapabilities = Object.freeze({
  needs: Object.freeze([]) as unknown as WorkcardCapabilityNeed[],
  grants: Object.freeze([]) as unknown as WorkcardCapabilityGrant[],
})

/**
 * The most needs one design used to keep.
 *
 * @deprecated No longer applied anywhere: a card holds every need its words state (plan rule: no cap
 * decides what a card may need). Kept exported for the readers built against it.
 */
export const WORKCARD_CAPABILITY_NEEDS_MAX = 4

/** Every {@link WorkcardCapabilityKind}, for a schema's `enum`: the grantable keys, then `library`. */
export const WORKCARD_CAPABILITY_KINDS: readonly WorkcardCapabilityKind[] =
  Object.freeze([...Object.values(CapabilityGrantKey), 'library'])

/** Every {@link WorkcardCapabilitySide}, for a schema's `enum`. */
export const WORKCARD_CAPABILITY_SIDES: readonly WorkcardCapabilitySide[] =
  Object.freeze(['common', 'backend', 'api', 'web', 'worker'])

/** Every {@link WorkcardCapabilitySource}, for a schema's `enum`. */
export const WORKCARD_CAPABILITY_SOURCES: readonly WorkcardCapabilitySource[] = Object.freeze(['stack', 'owlmeans', 'npm', 'own-code'])

/** Every {@link WorkcardCapabilityStatus}, for a schema's `enum`. */
export const WORKCARD_CAPABILITY_STATUSES: readonly WorkcardCapabilityStatus[] =
  Object.freeze(['planned', 'researching', 'installed', 'blocked', 'refused'])

/** The statuses a grant counts as GIVEN in — what `grantKeysOf` reads by default. */
export const WORKCARD_CAPABILITY_GRANTED: readonly WorkcardCapabilityStatus[] = Object.freeze(['planned', 'installed'])

/**
 * What a card needs BEYOND its blueprint, and how each need is met.
 *
 * A blueprint specializes a product; it never limits it. A card whose own words ask for something the
 * blueprint does not provide — a model answering a question, a mail provider, an MCP server — records
 * the need here, and a grant: a capability from the library's grant table, a published OwlMeans
 * package, or a vetted npm package. Every reader asks through this helper, because a design written
 * before the step carries no block, and "none" is both the safe reading and the true one.
 */

import { CapabilityGrantKey } from '../stack/consts.js'
import { NO_CAPABILITIES, WORKCARD_CAPABILITY_GRANTED } from './capabilities/consts.js'
import type { WorkcardCapabilitiesHelper, WorkcardCapabilityNeed, WorkcardDesignCapabilities } from './capabilities/types.js'

export const createWorkcardCapabilitiesHelper = (): WorkcardCapabilitiesHelper => {
  const order: readonly CapabilityGrantKey[] = Object.values(CapabilityGrantKey)

  const capabilitiesOf: WorkcardCapabilitiesHelper['capabilitiesOf'] = design => design?.capabilities ?? NO_CAPABILITIES

  const unionGrantKeys: WorkcardCapabilitiesHelper['unionGrantKeys'] = (...lists) => {
    const seen = new Set<unknown>(lists.flatMap(list => Array.isArray(list) ? list : []))

    return order.filter(key => seen.has(key))
  }

  const grantKeysOf: WorkcardCapabilitiesHelper['grantKeysOf'] = (design, statuses = WORKCARD_CAPABILITY_GRANTED) =>
    unionGrantKeys(capabilitiesOf(design).grants
      .filter(grant => statuses.includes(grant.status))
      .map(grant => grant.capability))

  const refusedNeedsOf: WorkcardCapabilitiesHelper['refusedNeedsOf'] = design => {
    const { needs, grants }: WorkcardDesignCapabilities = capabilitiesOf(design)

    return needs.filter((need: WorkcardCapabilityNeed) => {
      const own = grants.filter(grant => grant.need === need.key)

      return own.length > 0 && own.every(grant => grant.status === 'refused')
    })
  }

  const blockedNeedsOf: WorkcardCapabilitiesHelper['blockedNeedsOf'] = design => {
    const { needs, grants }: WorkcardDesignCapabilities = capabilitiesOf(design)

    return needs.filter((need: WorkcardCapabilityNeed) => {
      const own = grants.filter(grant => grant.need === need.key)

      return own.some(grant => grant.status === 'blocked')
        && !own.some(grant => WORKCARD_CAPABILITY_GRANTED.includes(grant.status))
    })
  }

  return { capabilitiesOf, grantKeysOf, refusedNeedsOf, blockedNeedsOf, unionGrantKeys }
}

/** The one reader of a design's capability needs and grants. */
export const workcardCapabilitiesHelper = createWorkcardCapabilitiesHelper()

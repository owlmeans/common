import { STRUCTURE_AREA_KINDS } from '../topology/structure/consts.js'
import { CreationMode } from './consts.js'
import { CREATION_MODE_DEFAULT, CREATION_MONOLITH_APPS_MIN, CREATION_MONOLITH_REQUIREMENTS_MIN } from './mode/consts.js'
import type { CreationModeHelper, CreationModeReason } from './mode/types.js'

/**
 * The creation mode's proposal and the mode in force (C15): `stories` unless the person chose otherwise;
 * `monolith` suggested for several apps or many requirements.
 */
export const createCreationModeHelper = (): CreationModeHelper => {
  const modes = new Set<string>(Object.values(CreationMode))

  const appsOf: CreationModeHelper['appsOf'] = structure =>
    (structure?.parts ?? []).filter(part => STRUCTURE_AREA_KINDS.includes(part.kind)).length

  const propose: CreationModeHelper['propose'] = input => {
    const apps = appsOf(input.structure)
    const requirements = typeof input.requirements === 'number' && Number.isFinite(input.requirements)
      ? Math.max(0, Math.floor(input.requirements))
      : undefined
    const reasons: CreationModeReason[] = []
    if (apps >= CREATION_MONOLITH_APPS_MIN) reasons.push('apps')
    if (requirements != null && requirements >= CREATION_MONOLITH_REQUIREMENTS_MIN) reasons.push('requirements')

    return {
      suggested: reasons.length > 0 ? CreationMode.Monolith : CREATION_MODE_DEFAULT,
      reasons,
      apps,
      ...(requirements != null ? { requirements } : {}),
    }
  }

  const inForce: CreationModeHelper['inForce'] = choice =>
    choice != null && modes.has(choice) ? choice as CreationMode : CREATION_MODE_DEFAULT

  return { appsOf, propose, inForce }
}

export const creationModeHelper = createCreationModeHelper()

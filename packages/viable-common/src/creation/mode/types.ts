import type { StructureRef } from '../../topology/structure/types.js'
import type { CreationMode } from '../consts.js'

// Kept as a type: a closed string union.
/** Why the monolithic mode is suggested: the project has several apps, or many requirements. */
export type CreationModeReason = 'apps' | 'requirements'

/** What a mode proposal is read from. */
export interface CreationModeInput {
  /** The project's structure — its apps are the parts that serve areas. */
  structure?: StructureRef | null
  /** How many `story` and `rule` requirements were stated; unknown before the requirements are read. */
  requirements?: number | null
}

/**
 * The mode a structure step proposes beside the parts (C15): `stories` by default, `monolith` suggested for
 * `CREATION_MONOLITH_APPS_MIN` or more apps or `CREATION_MONOLITH_REQUIREMENTS_MIN` or more requirements. A
 * suggestion only: the person's agreement fixes the mode.
 */
export interface CreationModeProposal {
  suggested: CreationMode
  /** Why `monolith` is suggested; `[]` for `stories`. */
  reasons: CreationModeReason[]
  /** The apps counted. */
  apps: number
  /** The requirements counted, when they were known. */
  requirements?: number
}

/** The creation mode's one reading: the proposal, and the mode in force. */
export interface CreationModeHelper {
  /** The parts that serve areas (the pairs, `main` included, and the webs); `0` for no structure. */
  appsOf: (structure?: StructureRef | null) => number
  /** The proposal for `input`. Pure. */
  propose: (input: CreationModeInput) => CreationModeProposal
  /** The mode in force: a known `choice` (the person's), else `CREATION_MODE_DEFAULT`. */
  inForce: (choice?: string | null) => CreationMode
}

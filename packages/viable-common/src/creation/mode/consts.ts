import { CreationMode } from '../consts.js'
import type { CreationModeReason } from './types.js'

/** The mode a project is planned in when nobody chose one (C15). */
export const CREATION_MODE_DEFAULT = CreationMode.Stories

/** From this many apps (parts serving areas) on, the monolithic mode is suggested. */
export const CREATION_MONOLITH_APPS_MIN = 2

/** From this many stated `story` and `rule` requirements on, the monolithic mode is suggested. */
export const CREATION_MONOLITH_REQUIREMENTS_MIN = 25

/** Every {@link CreationModeReason}, for a schema's `enum`. */
export const CREATION_MODE_REASONS: readonly CreationModeReason[] = Object.freeze(['apps', 'requirements'])

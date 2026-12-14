import type { TestLevel } from '../../testing/consts.js'
import type { StructureRef } from '../../topology/structure/types.js'
import type { TargetTestKind } from '../consts.js'
import type { IntegrityViolation, TargetFileMap } from '../types.js'

/**
 * The test tree of a target (`tests/`) and the one rule that keeps it out of the application: where each
 * level's tests live, which folder a path is in, and which application file reaches into it. Pure — no IO;
 * a caller reads the files.
 */
export interface TargetTestTreeHelper {
  /** `tests/<level>[/<app>]` — the folder a level's tests (of one app, when named) live in; what the executor runs. */
  scopeOf: (level: TestLevel, app?: string) => string

  /** The folder of the test tree a project-relative path lies in; null outside `tests/` and for a file directly in it. */
  kindOf: (path: string) => TargetTestKind | null

  /**
   * The static home site's browser specs, `tests/e2e/<site part>` — null for a project without a site part.
   * The site part (`.parts/site`) is no app of the map: it has no api, no areas and no personas, so its
   * tests are browser specs alone, in a folder named after the part.
   */
  siteScopeOf: (structure?: StructureRef | null) => string | null

  /**
   * {@link IntegrityRule.TestReference} over one file: an application file (under the packages directory)
   * importing the test tree or the test kit, or a package manifest declaring the kit. Any other path
   * answers none.
   */
  referencesOf: (path: string, text: string) => IntegrityViolation[]

  /** {@link TargetTestTreeHelper.referencesOf} over every readable file of a map; `null` entries are skipped. */
  verifyReferences: (files: TargetFileMap) => IntegrityViolation[]
}

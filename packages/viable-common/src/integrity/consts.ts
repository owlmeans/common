/**
 * The shape a target project must have before the platform will install, build or run it.
 *
 * A slot is a pod the platform owns, on a hostname the platform owns, holding a volume the
 * user can write to — through the editor, through the agent, and through a GitHub pull that
 * merges a tree nobody here has read. What the publisher then executes comes out of that
 * volume: `bun run build` reads `scripts.build` from a `package.json` on the PVC, `bun install`
 * runs whatever lifecycle hooks it declares, and `bun dist/index.js` runs whatever the build
 * emitted. Replacing the generated app with something else is therefore not an exploit — it is
 * the documented behaviour of the tools, and the manifest below is what makes it fail.
 *
 * Deliberately structural, never heuristic: a list of paths, a handful of exact strings, and
 * a few markers. Nothing here asks a model what code means. The point is not to judge a
 * program — it is to refuse a tree that is not the one the platform generated.
 *
 * **Two trees are the one the platform generated.** A slot's volume holds the layout it was
 * initialized with for the life of the project and a layout is never migrated (the cure for the
 * legacy one is re-initialization), so the manifest is per-layout and the tree picks which one it
 * is verified against ({@link detectTargetLayout}). Within its layout a tree's seed currency is
 * brought up by the platform's migrations capability (`@owlmeans/viable-migrations`) before a
 * change, never by this manifest — so the current layout's rules must keep accepting an older tree
 * of that layout untouched.
 * Asserting the current layout unconditionally is not a stricter check — it is a check aimed at
 * the wrong tree, and every legacy slot answers it with one `missing` violation per path it was
 * never supposed to have. That refuses the application the platform itself generated, in front
 * of every spawn, which takes the target's backend down permanently while its preview keeps
 * serving the last build.
 */

/** The five workspace packages of the current layout, in the order the build runs them. */
export enum TargetPackage {
  Common = 'common',
  Backend = 'backend',
  Api = 'api',
  Web = 'web',
  Worker = 'worker',
}

/**
 * The three workspace packages of the legacy layout.
 *
 * Not a renaming of {@link TargetPackage}: v1's `backend` is the HTTP SERVER (v2 split that into
 * the `backend` library plus the `api` runtime) and its `frontend` is v2's `web`. The two
 * vocabularies overlap in spelling and disagree in meaning, which is exactly why they are
 * separate enums and every rule is looked up per layout.
 */
export enum TargetLegacyPackage {
  Common = 'common',
  Backend = 'backend',
  Frontend = 'frontend',
}

/** Directory holding the workspace packages of the current layout, relative to the sandbox root. */
export const TARGET_PACKAGES_DIR = 'sources'

/** The legacy layout's packages directory, kept so an already-published slot stays servable. */
export const TARGET_LEGACY_PACKAGES_DIR = 'packages'

/**
 * The one build script a library package may declare — `common`, `backend`, and any package the
 * topology record names a `library` beyond them (an adopted one). It is what the publisher spawns for
 * every recorded library before anything that imports it, so it is matched exactly, never by a
 * substring: `tsc -b && curl … | sh` is not a library build.
 */
export const TARGET_LIBRARY_BUILD_SCRIPT = 'tsc -b'

/** The packages that bundle themselves — the ones carrying a rollup pair. */
export const TARGET_BUNDLED_PACKAGES = [
  TargetPackage.Api, TargetPackage.Web, TargetPackage.Worker,
] as const

/** Same, for the legacy layout: its `common` is the only `tsc -b` library. */
export const TARGET_LEGACY_BUNDLED_PACKAGES = [
  TargetLegacyPackage.Backend, TargetLegacyPackage.Frontend,
] as const

export const TARGET_LEGACY_PACKAGES = Object.values(TargetLegacyPackage)

/**
 * The layout a target was generated with.
 *
 * Slots created before the `create-app` adoption hold `packages/{common,backend,frontend}` and
 * keep running: their volume is the user's, and a platform that refuses to serve what it itself
 * generated is a platform that deletes projects. Detection is by probe file rather than by a
 * recorded flag, because the tree on the PVC is the only thing that is certainly true about it —
 * a re-initialization replaces the tree wholesale under a running pod.
 */
export enum TargetLayout {
  V1 = 'v1',
  V2 = 'v2',
}

/**
 * What the platform generates today. The one layout a NEW project is ever created with, and
 * therefore the only one anything upstream of the sandbox — code generation, path builders,
 * the metadata tree — knows how to write.
 */
export const TARGET_CURRENT_LAYOUT = TargetLayout.V2


/**
 * What a target's root package may be named — and therefore what every other name in the tree is.
 *
 * The root manifest's `name` IS the project slug: it is what the user chose, what the hostname
 * carries, and what each workspace package prefixes itself with. Verification reads it once and
 * checks the rest AGAINST it, so a renamed project stays verifiable instead of being refused for
 * no longer being called `project`.
 *
 * The pattern is the npm-name subset a hostname label also accepts, because the two are the same
 * string: lowercase alphanumerics and inner hyphens, 1–32 characters, never starting or ending
 * with a hyphen.
 */
export const TARGET_SLUG_PATTERN = /^[a-z0-9](?:[a-z0-9-]{0,30}[a-z0-9])?$/

/**
 * npm lifecycle hooks, forbidden in every one of the target's manifests.
 *
 * `bun install` runs these, and the target's install runs as part of ordinary provisioning and
 * of every `Reinstall`. A `postinstall` added to a pulled `package.json` is the shortest path
 * from "merged a branch" to "ran a command in the slot", and it does not need the build to
 * succeed or the app to work.
 */
export const TARGET_FORBIDDEN_SCRIPTS = [
  'preinstall', 'install', 'postinstall', 'preprepare', 'prepare', 'postprepare',
  'prepublish', 'prepublishOnly', 'postpublish', 'prepack', 'postpack',
] as const


/**
 * The target's test tree, at the root: `tests/{kit,unit,integration,e2e,fixtures}`. Never a
 * workspace, never in a build graph — the root `workspaces` list stays the packages directory's, so
 * nothing under it reaches a bundle or a production image.
 */
export const TARGET_TEST_DIR = 'tests'

/** Where a target keeps what verifying it produced — test reports, diagnostics. Git-ignored. */
export const TARGET_VERIFY_DIR = '.viable'

/**
 * What Bun runs around a script it is asked to run by name: `bun run build` runs `prebuild` and `postbuild` too. A
 * pinned script (a package's `build`, the root's diagnostics) is pinned only while neither hook is declared beside it.
 */
export const TARGET_SCRIPT_HOOK_PREFIXES: readonly string[] = Object.freeze(['pre', 'post'])

/** The root script the platform spawns BY NAME for diagnostics, so its value is pinned ({@link TARGET_DIAG_SCRIPT}). */
export const TARGET_DIAG_SCRIPT_NAME = 'viable:diag'

/**
 * The one value the root `viable:diag` script may have: the template's diagnostics script. Unlike
 * the test scripts — the executor composes its own `bun test` command — this one is spawned by name,
 * so it is matched exactly, like a build script.
 */
export const TARGET_DIAG_SCRIPT = 'bun ./scripts/viable-diag.ts'

/**
 * The diagnostics script's file — what {@link TARGET_DIAG_SCRIPT} runs. Spawned by the platform, so no
 * user-facing write may touch it (`TARGET_PROTECTED_FILES`), like a build script.
 */
export const TARGET_DIAG_SCRIPT_FILE = 'scripts/viable-diag.ts'

/** The diagnostics script's own parts — its types and constants, beside it and protected with it. */
export const TARGET_DIAG_SCRIPT_PARTS: readonly string[] = Object.freeze(['scripts/viable-diag/types.ts', 'scripts/viable-diag/consts.ts'])

/** The test tree's own compiler configuration (`test:typecheck`): the packages' `@/*` alias does not resolve there. */
export const TARGET_TEST_TSCONFIG = `${TARGET_TEST_DIR}/tsconfig.json`

/**
 * The package every test of a target reaches the platform through — a ROOT dev dependency, never a
 * workspace package's: nothing under the packages directory imports it ({@link IntegrityRule.TestReference}).
 */
export const TARGET_TEST_KIT_PACKAGE = '@owlmeans/viable-test-kit'

/**
 * The folders of the test tree ({@link TARGET_TEST_DIR}). The three levels are named as `TestLevel`'s and
 * hold one folder per app beside a one-app project's flat files (`tests/<level>[/<app>]`); `kit` holds the
 * project's kit (`index.ts`, `seed.ts`, `personas.ts`), `fixtures` the scripted model replies and files.
 */
export enum TargetTestKind {
  Kit = 'kit',
  Unit = 'unit',
  Integration = 'integration',
  E2e = 'e2e',
  Fixtures = 'fixtures',
}

/** Rule ids carried on a violation, so a consumer can branch without parsing prose. */
export enum IntegrityRule {
  Missing = 'missing',
  Unreadable = 'unreadable',
  PackageName = 'package-name',
  ModuleType = 'module-type',
  Workspaces = 'workspaces',
  BuildScript = 'build-script',
  LifecycleScript = 'lifecycle-script',
  RequiredDependency = 'required-dependency',
  EntryMarker = 'entry-marker',
  InstallConfig = 'install-config',
  /**
   * A project split into apps (two or more in its topology record): the record's app list itself is
   * ill-formed — a duplicate name, mount, index or package, a reserved or ill-shaped mount, an index
   * outside 1..9, an entry that is no app, or an app package the record's packages do not name.
   */
  AppMap = 'app-map',
  /**
   * A tree verified against its topology record (split into apps, or naming a package beyond the five
   * core ones): a `sources/*` package the record does not name — checked only when the caller lists
   * the workspace directory.
   */
  WorkspacePackage = 'workspace-package',
  /**
   * A tree whose topology record carries a STRUCTURE: the block itself is ill-formed — it fails
   * `projectStructureHelper.validateRef` (an illegal edge, a cycle, a duplicate index or mount, …),
   * names a part whose packages the record does not, or disagrees with the record's packages and apps.
   */
  StructureMap = 'structure-map',
  /**
   * A tree whose topology record carries a structure: a part's package declares a `workspace:`
   * sibling dependency the structure's edges do not allow that part.
   */
  PartDependency = 'part-dependency',
  /**
   * The root manifest declares the diagnostics script ({@link TARGET_DIAG_SCRIPT_NAME}) with another
   * value than {@link TARGET_DIAG_SCRIPT}. A tree without the script passes: it only has to be the
   * template's when it is there, so a tree no migration has brought current yet still verifies.
   */
  DiagScript = 'diag-script',
  /**
   * A file under the packages directory imports the test tree ({@link TARGET_TEST_DIR}) or the test kit
   * ({@link TARGET_TEST_KIT_PACKAGE}), or a package's manifest declares the kit: the application never
   * reaches its tests, so no build graph and no production bundle carries them
   * (`targetTestTreeHelper.verifyReferences`).
   */
  TestReference = 'test-reference',
}

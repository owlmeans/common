import type { LazyService } from '@owlmeans/context'
import type {
  AdvisorySeverity, LockEntryVerdict, PackagePolicy, PackageReason, PackageVerdictKind, ReasonEffect,
} from './consts.js'

/** A source repository as a registry declares it. */
export interface PackageRepository {
  /** The address as declared (any form the registry accepts: a URL, a `host:owner/name` shorthand…). */
  url: string
  /** The package's directory inside the repository, for a package published from a monorepo. */
  directory?: string
  /** A browsable https page of the repository (and directory), when the adapter can derive one. */
  web?: string
}

/** A conditional exports map exactly as a manifest declares it: a path, a list, or subpaths/conditions. */
export type PackageExportsMap = string | null | PackageExportsMap[] | { [key: string]: PackageExportsMap }

/**
 * How the latest version is imported, as its own manifest declares it (npm: `type`, `main`, `module`,
 * `types`/`typings`, `exports`). Facts for a consumer documenting the package; no verdict rule reads them.
 */
export interface PackageEntry {
  /** The module system its `.js` files use (`module`, `commonjs`); absent when undeclared. */
  type?: string
  /** The main (CommonJS or default) entry file. */
  main?: string
  /** The ESM entry file bundlers read. */
  module?: string
  /** The type declarations entry. */
  types?: string
  /** The exports map, unchanged. */
  exports?: PackageExportsMap
}

/**
 * What a registry knows about one package, in provider-neutral terms. An adapter maps its own
 * documents onto it; the inspector judges nothing else.
 */
export interface PackageFacts {
  /** The name as the registry spells it. */
  name: string
  description?: string
  /** The version the registry installs by default. */
  latest?: string
  /** When the name was first published (ISO date-time). */
  created?: string
  /** When the package last changed (ISO date-time). */
  modified?: string
  /** How many versions are published; absent when the registry's document was too large to count. */
  versionCount?: number
  /** How many people may publish it; absent when unknown. */
  maintainerCount?: number
  /** The latest version's deprecation message. */
  deprecated?: string
  /** The install-time hooks the latest version runs (names only — never their commands). */
  installScripts: string[]
  repository?: PackageRepository
  homepage?: string
  license?: string
  /** The registry's own page of the package. */
  page?: string
  /** The latest version was published with a build provenance attestation. */
  provenance: boolean
  /** The registry marks the name as a security placeholder (a removed package's name, held). */
  holding: boolean
  /** Every version was withdrawn; nothing can be installed. */
  unpublished: boolean
  /** The package's readme, possibly cut at the adapter's limit. */
  readme?: string
  /** `readme` was cut at the adapter's limit. */
  readmeTruncated?: boolean
  /** The latest version's entry points; absent when its manifest declares none or was not read. */
  entry?: PackageEntry
  /** The registry's document was larger than the adapter reads: fields it could not reach are absent. */
  partial?: boolean
}

/** The manifest a repository itself carries at the package's place (its directory, or the root). */
export interface RepositoryManifest {
  /** The package name the manifest declares. */
  name: string
  /**
   * The manifest is a workspace or private root: it may name the repository rather than the package
   * published from it, so a different name there is evidence only when it is a near name.
   */
  root: boolean
}

/**
 * The port an ecosystem's registry adapter implements (`@owlmeans/package-registry-npm` for npm).
 * Every member answers "nothing" with `null` and throws only when the registry cannot be asked.
 */
export interface PackageRegistry {
  /** The registry's id — what the inspector host keys it by (`'npm'`). */
  id: string
  /**
   * The facts of one package; `null` when the registry has no such name.
   *
   * @throws {PackageRegistryError} when the registry fails, times out or answers something unreadable.
   */
  manifest: (name: string) => Promise<PackageFacts | null>
  /**
   * Weekly downloads per name — every requested name is a key; `null` for a name the registry does not
   * know.
   *
   * @throws {PackageRegistryError}
   */
  downloads: (names: string[]) => Promise<Record<string, number | null>>
  /**
   * Existing names near `name` that a person mistyping it — or an imitator — could mean, most
   * downloaded first. Derived by the adapter (the name helper's variants, filtered to names that
   * exist); never the name itself.
   *
   * @throws {PackageRegistryError}
   */
  neighbours: (name: string) => Promise<string[]>
  /**
   * The manifest the repository itself carries for the package; `null` when it cannot be located or
   * read, or declares no name.
   *
   * @throws {PackageRegistryError} when the repository host fails — the inspector treats it as
   *   inconclusive.
   */
  repositoryManifest: (repository: PackageRepository) => Promise<RepositoryManifest | null>
  /**
   * Packages matching a free-text query, best match first — what a research agent discovers
   * candidates with. Optional: an adapter without search omits it.
   *
   * @throws {PackageRegistryError}
   */
  search?: (text: string, options?: PackageSearchOptions) => Promise<PackageSearchResult[]>
  /**
   * Every published version with its publish date, deprecation and install hooks — what the install
   * policy picks a release from. `null` when the registry has no such name. A registry document too
   * large to read whole answers `partial` (dates absent; an insights source supplies them).
   *
   * @throws {PackageRegistryError}
   */
  versions?: (name: string) => Promise<PackageVersions | null>
  /**
   * The registry's own security advisories affecting each coordinate. A coordinate without a version
   * is skipped by an adapter that can only ask about versions.
   *
   * @throws {PackageRegistryError}
   */
  advisories?: (batch: PackageCoordinate[]) => Promise<PackageAdvisory[]>
  /**
   * One release's published archive, its integrity verified against the registry's own digest and
   * its size capped; `null` when the registry has no such release.
   *
   * @throws {PackageRegistryError} for an archive larger than the cap, a digest that does not match
   *   or none declared.
   */
  tarball?: (name: string, version: string) => Promise<PackageTarball | null>
  /**
   * What one release needs — the latest when no version is given. Optional: without it the install policy
   * reads no tree (`platform-binary` is never found). `null` when the registry has no such release.
   *
   * @throws {PackageRegistryError}
   */
  relations?: (name: string, version?: string) => Promise<PackageRelations | null>
  /**
   * Names whose install hooks the ecosystem's installer trusts by default — the install policy lets
   * them run scripts. Optional; the inspector's `trustedInstallScripts` option wins.
   */
  trustedInstallScripts?: readonly string[]
}

export interface PackageSearchOptions {
  /** At most this many results; the adapter's default when absent. */
  size?: number
}

/** One package a registry search found. */
export interface PackageSearchResult {
  name: string
  /** The version the registry installs by default. */
  version: string
  description?: string
  links: PackageSearchLinks
  license?: string
  /** When the found version was published (ISO date-time). */
  published?: string
  weeklyDownloads?: number
  /** How many packages depend on it, when the registry says. */
  dependents?: number
  /** The registry's own relevance score (higher is better); comparable only within one answer. */
  score?: number
}

export interface PackageSearchLinks {
  /** The registry's own page of the package. */
  page?: string
  homepage?: string
  repository?: string
  bugs?: string
}

/** A package, or one release of it. */
export interface PackageCoordinate {
  name: string
  /** Absent: every version of the package. */
  version?: string
}

/** One published version, as the install policy reads it. */
export interface PackageVersionFacts {
  version: string
  /** When it was published (ISO date-time); absent when the registry document was too large to read whole. */
  published?: string
  /** Its deprecation message. */
  deprecated?: string
  /** The install-time hooks it runs (names only); absent when unknown. */
  installScripts?: string[]
  /** A prerelease (`1.0.0-rc.1`) or not a semantic version at all — never chosen. */
  prerelease: boolean
}

export interface PackageVersions {
  name: string
  /** The version the registry installs by default. */
  latest?: string
  /** Every version, in the registry's order. */
  versions: PackageVersionFacts[]
  /** The registry's document was too large to read whole: `published` is absent. */
  partial?: boolean
}

/** An installed entry given to the lock audit. */
export interface PackageLockEntry extends PackageCoordinate {
  /**
   * The names of its optional dependencies in the lockfile. Give them for an entry that runs on a server:
   * a native build bound to one C library among them blocks (`platform-binary`).
   */
  optional?: string[]
}

/** What one release needs to run. */
export interface PackageRelations {
  name: string
  version: string
  /** The names it cannot run without. */
  dependencies: string[]
  /** The names an installer may leave out — native builds, one per platform, are among them. */
  optional: string[]
}

/** A native binary in a package's tree that runs on one C library only. */
export interface PackageBoundBinary {
  /** The packages leading to it, from the inspected one to the one that ships it. */
  path: string[]
  /** The build an installer picks on a glibc server (`x-linux-x64-gnu`). */
  build: string
}

/** One security advisory affecting a package or one of its releases, normalised across sources. */
export interface PackageAdvisory {
  /** The advisory's id — a GHSA id when the source carries one, so sources merge. */
  id: string
  /** The source that reported it (`osv`, `npm`). */
  source: string
  severity: AdvisorySeverity
  /** The source marks the package as malicious (malware, not a flaw). */
  malicious: boolean
  title?: string
  url?: string
  /** The coordinate asked about that it affects. */
  affects: PackageCoordinate
  /** The affected range as the source states it, when it does. */
  range?: string
  /** Other ids of the same advisory (CVE, the source's own id). */
  aliases?: string[]
}

/** One release's archive, integrity-checked. */
export interface PackageTarball {
  name: string
  version: string
  /** The archive as published (a gzipped tar for npm). */
  bytes: Uint8Array
  /** The digest it was verified against (SRI form, `sha512-…`). */
  integrity: string
  size: number
}

/**
 * A security advisory database (`@owlmeans/package-advisories-osv` for OSV.dev). Answers every
 * advisory affecting each coordinate; throws only when the source cannot be asked.
 */
export interface PackageAdvisories {
  /** The source's id (`'osv'`) — named in an `unavailable` finding. */
  id: string
  /** @throws {PackageSourceError} when the source fails, times out or answers something unreadable. */
  query: (batch: PackageCoordinate[]) => Promise<PackageAdvisory[]>
}

/** A project (a source repository) a release is related to, as an insights source records it. */
export interface PackageProjectRef {
  /** The project id — `<host>/<owner>/<name>`, e.g. `github.com/iamkun/dayjs`. */
  id: string
  /** `source` for the source repository, `issues` for the issue tracker, `other` otherwise. */
  kind: 'source' | 'issues' | 'other'
  /** The relation is attested (build provenance), not only declared in metadata. */
  attested: boolean
}

/** What an insights source knows about one release. */
export interface PackageVersionInsight {
  /** When it was published (ISO date-time). */
  publishedAt?: string
  /** Ids of the advisories the source links to the release. */
  advisoryKeys: string[]
  projects: PackageProjectRef[]
  deprecated?: boolean
  licenses?: string[]
  /** A verified build provenance attestation. */
  provenance?: boolean
}

/** What an insights source knows about a project. */
export interface PackageProjectInsight {
  id: string
  stars?: number
  forks?: number
  openIssues?: number
  /** The OpenSSF Scorecard overall score, 0–10. */
  scorecard?: number
  license?: string
  description?: string
}

/**
 * A package reputation source (`@owlmeans/package-insights-depsdev` for deps.dev). `null` = unknown to
 * it; throws only when the source cannot be asked.
 */
export interface PackageInsights {
  /** The source's id (`'deps.dev'`) — named in an `unavailable` finding. */
  id: string
  /** @throws {PackageSourceError} */
  version: (name: string, version: string) => Promise<PackageVersionInsight | null>
  /** @throws {PackageSourceError} */
  project: (id: string) => Promise<PackageProjectInsight | null>
}

/** The numbers the rules compare against. */
export interface PackageInspectorThresholds {
  /** A near name with at least this many times the weekly downloads is imitated (`lookalike`). */
  lookalikeRatio: number
  /** A near name this many times more downloaded is compared by description (`copied-description`). */
  copiedRatio: number
  /** A near name below this many weekly downloads is never a lookalike target. */
  minTargetDownloads: number
  /** At or above this many weekly downloads a package is `popular`: the imitation and repository rules spare it. */
  popularDownloads: number
  /** Below this many weekly downloads a package has `low-downloads`. */
  lowDownloads: number
  /** First published fewer than this many days ago is `young`. */
  youngDays: number
  /** How many far more popular near names have their descriptions read. */
  maxDescriptionChecks: number
  /** The edit distance within which a workspace root's name counts as a near name. */
  nearDistance: number
  /** Install policy: first published fewer than this many days ago is `young` (blocking with `low-downloads`). */
  installYoungDays: number
  /** Install policy: at least this many weekly downloads (with a verified repository and age) vouch for a name. */
  vouchDownloads: number
  /** Install policy: at least this many days since first publish (with downloads and a verified repository) vouch for a name. */
  vouchAgeDays: number
  /** Install policy: how many aged releases are asked about before the package is refused as vulnerable. */
  maxReleaseTries: number
  /** Install policy: how many publish dates are asked of the insights source when the registry's document was partial. */
  maxDateLookups: number
  /** Install policy: how many packages of a tree are asked what they need, breadth first. */
  maxTreeLookups: number
  /** Install policy: an OpenSSF Scorecard below this is a caution, at or above a positive. */
  scorecardCaution: number
  /** Install policy: at least this many repository stars are a positive. */
  starsPositive: number
  /** Install policy: fewer repository stars than this are a caution. */
  starsCaution: number
}

/** One sign the inspector found, with its weight and an English explanation. */
export interface PackageFinding {
  reason: PackageReason
  effect: ReasonEffect
  /** One deterministic sentence for a person or a log, e.g. `imitates lodash: 199506230 weekly downloads against 13852`. */
  detail: string
}

/** Where the package's documentation is. */
export interface PackageDocs {
  homepage?: string
  /** The repository's browsable page, else its declared address. */
  repository?: string
  /** The registry's own page of the package. */
  page?: string
  /** The registry holds a readme (`facts.readme`). */
  readme: boolean
}

/** The inspector's conclusion about one named package. */
export interface PackageVerdict {
  /** The name as asked. */
  name: string
  /** The registry that was asked. */
  registry: string
  verdict: PackageVerdictKind
  /** Every reason, blocking first, then cautions, then positives. */
  reasons: PackageReason[]
  /** The same reasons with their weight and explanation, in the same order. */
  findings: PackageFinding[]
  /**
   * The genuine package this one imitates (a `lookalike` or `copied-description` target) — or, for a
   * name the registry does not know, the popular one it most likely misspells.
   */
  lookalikeOf?: string
  /** Weekly downloads; `null` when the registry reports none. */
  downloads: number | null
  /** The registry's facts; `null` when the name is unknown or the registry could not be asked. */
  facts: PackageFacts | null
  docs: PackageDocs
  /** The person's stated purpose, carried for the consumer unchanged; no rule reads it. */
  intent?: string
  /** Where the package will run (`server`, `browser`), carried unchanged; only `platform-binary` reads it. */
  side?: string
  /** Install policy: the release to install — absent when none passes. */
  chosen?: PackageChosenVersion
  /** Install policy: the facts the install rules judged by. */
  install?: PackageInstallFacts
}

/** The release the install policy chose. */
export interface PackageChosenVersion {
  version: string
  /** When it was published (ISO date-time). */
  published: string
}

/** One release the install policy considered, newest first. */
export interface PackageConsideredRelease {
  version: string
  published?: string
  /** Ids of the advisories that passed it over (moderate or above, or malicious). */
  advisories: string[]
  chosen?: boolean
}

/** What the install policy read, beside the registry facts. */
export interface PackageInstallFacts {
  policy: PackagePolicy
  minReleaseAgeDays: number
  /** When the name was first published (ISO date-time), from the registry or the insights source. */
  firstPublished?: string
  /** The aged, stable, non-deprecated releases asked about, newest first. */
  considered: PackageConsideredRelease[]
  /** Every advisory found for the package and the releases considered, merged by id. */
  advisories: PackageAdvisory[]
  /** The insights source's facts of the chosen (else the latest) release. */
  insight: PackageVersionInsight | null
  /** The insights source's facts of its source repository. */
  project: PackageProjectInsight | null
  /** The cited sources that name the package and are not its own pages. */
  sources: string[]
  /** The install hooks the chosen (else the latest) release runs. */
  installScripts: string[]
  /** The native binary its tree is bound to one C library by; absent when none was found. */
  bound?: PackageBoundBinary
}

export interface PackageInspectOptions {
  /** What the person wants the package for ("for dates"); carried onto the verdict. */
  intent?: string
  /**
   * Install policy: addresses of independent cited sources that name the package (a search answer's
   * citations). One that is the package's own homepage, repository or registry page is not
   * independent and is ignored.
   */
  sources?: string[]
  /** Where the package will run (`server`, `browser`); carried onto the verdict. */
  side?: string
}

export interface PackageInspectRequest extends PackageInspectOptions {
  name: string
}

export interface PackageInspectorOptions {
  registry: PackageRegistry
  thresholds?: Partial<PackageInspectorThresholds>
  /** How many packages `inspectAll` inspects at once. Default `DEFAULT_INSPECT_CONCURRENCY`. */
  concurrency?: number
  /** The clock `young` is measured against, in epoch ms. Default `Date.now`. */
  now?: () => number
  /** The rule set. Default `drafting` — the original verdicts, unchanged. */
  policy?: `${PackagePolicy}`
  /** Install policy (and `auditLock`): the advisory database asked beside the registry's own advisories. */
  advisories?: PackageAdvisories | null
  /** Install policy (and `auditLock`): the reputation and publish-date source. */
  insights?: PackageInsights | null
  /** Install policy: the youngest release age chosen, in days. Default `DEFAULT_MIN_RELEASE_AGE_DAYS` (7). */
  minReleaseAgeDays?: number
  /** Install policy: names allowed to run install hooks. Default: the registry's `trustedInstallScripts`, else none. */
  trustedInstallScripts?: readonly string[]
  /** Install policy: the SPDX license ids admitted. Default `DEFAULT_ALLOWED_LICENSES`. */
  licenses?: readonly string[]
}

/** The verdict engine over one registry. Deterministic for the same registry answers and clock. */
export interface PackageInspector {
  /** The id of the registry it asks. */
  registry: string
  thresholds: Readonly<PackageInspectorThresholds>
  /**
   * The verdict on one package. Never throws: a registry that cannot be asked yields `unknown` with
   * `unavailable`.
   */
  inspect: (name: string, options?: PackageInspectOptions) => Promise<PackageVerdict>
  /**
   * Verdicts in request order, with bounded concurrency; a name asked twice (with the same `sources`)
   * is inspected once.
   */
  inspectAll: (requests: Array<string | PackageInspectRequest>) => Promise<PackageVerdict[]>
  /** The rule set its verdicts are judged by. */
  policy: PackagePolicy
  /**
   * A transitive audit of installed entries (a lockfile diff): malicious entries and advisories of
   * high, critical or unknown severity block, lower ones are cautions; a native binary bound to one C
   * library blocks an entry given with its `optional` names; each entry dated through the
   * insights source, else the registry. Never throws: a source that cannot be asked makes the
   * entries `unknown`.
   */
  auditLock: (entries: PackageLockEntry[]) => Promise<PackageLockAudit[]>
}

/** An advisory as a lock audit weighs it. */
export interface PackageLockAdvisory extends PackageAdvisory {
  effect: ReasonEffect
}

/** The audit of one installed entry. */
export interface PackageLockAudit {
  name: string
  version: string
  verdict: LockEntryVerdict
  malicious: boolean
  advisories: PackageLockAdvisory[]
  /** When the entry was published (ISO date-time), when a source knows. */
  published?: string
  /** Every sign, blocking first: `malicious`, `vulnerable`, `young` (published within `minReleaseAgeDays`), `unavailable`. */
  findings: PackageFinding[]
}

/**
 * The context's package inspector host: one inspector per registry id. Reached with
 * `ensurePackageInspectorService(ctx)`; filled by `appendPackageInspector` (an adapter's `append*`
 * calls it).
 */
export interface PackageInspectorService extends LazyService {
  /** Add an inspector; one of the same registry id is replaced. */
  register: (inspector: PackageInspector) => void
  /**
   * The inspector of `registry`; without an id, the only registered one. `null` when none is
   * registered under the id, or when no id is given and none or several are registered.
   */
  get: (registry?: string | null) => PackageInspector | null
  /** Every registered inspector, in registration order. */
  list: () => PackageInspector[]
}

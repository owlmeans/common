import type { PackageInspectorThresholds } from './types.js'

/** The package inspector host's service alias (`ensurePackageInspectorService`). */
export const PACKAGE_INSPECTOR_SERVICE = 'package-inspector'

/** What the inspector concludes about one named package. */
export enum PackageVerdictKind {
  /** No warning sign blocks it: the package is the one its name says. */
  Genuine = 'genuine',
  /** A blocking sign: a lookalike, a placeholder, a copied identity or a risky young package. */
  Suspicious = 'suspicious',
  /** The registry does not know the name, or could not be asked. Never installable. */
  Unknown = 'unknown',
}

/** Why a verdict is what it is — every sign the inspector found, blocking, cautionary or positive. */
export enum PackageReason {
  /** The registry has no package of this name. */
  NotFound = 'not-found',
  /** The registry could not be asked (a failure, a timeout, an unreadable answer). */
  Unavailable = 'unavailable',
  /** The registry marks the name as a security placeholder held after a removal. */
  Holding = 'holding',
  /** Every version was withdrawn from the registry. */
  Unpublished = 'unpublished',
  /** The latest version carries a deprecation message. */
  Deprecated = 'deprecated',
  /** A near name is far more popular: this one imitates it. */
  Lookalike = 'lookalike',
  /** The description repeats a far more popular near name's, word for word. */
  CopiedDescription = 'copied-description',
  /** First published only recently. */
  Young = 'young',
  /** Hardly anybody downloads it. */
  LowDownloads = 'low-downloads',
  /** The latest version runs scripts while it is installed. */
  InstallScripts = 'install-scripts',
  /** No source repository is declared. */
  NoRepository = 'no-repository',
  /** The declared repository's own manifest names another package. */
  RepositoryMismatch = 'repository-mismatch',
  /** Positive: the latest version was published with a build provenance attestation. */
  Provenance = 'provenance',
  /** Positive: downloaded by very many. */
  Popular = 'popular',
  /** Install policy: no release is old enough (`minReleaseAgeDays`), stable and not deprecated. */
  NoAgedRelease = 'no-aged-release',
  /** Install policy: an advisory source marks the package (or a release of it) as malicious. */
  Malicious = 'malicious',
  /**
   * Install policy: an advisory affects the release — blocking at moderate severity or above (an
   * unknown severity counts as moderate); a caution for a low one or a newer release passed over.
   */
  Vulnerable = 'vulnerable',
  /**
   * Install policy: nothing vouches for the name — no independent source names it, and it lacks the
   * downloads, the verified repository and the age that would (a hallucinated or squatted name).
   */
  Unvouched = 'unvouched',
  /** Install policy: the license is outside the allowed list (or none is declared). */
  LicenseNotAllowed = 'license-not-allowed',
  /**
   * Install policy: the package, or one it needs, ships a native binary per platform, bound to one C
   * library — an installed tree moved between a glibc and a musl image does not run. A caution for a
   * package of the browser.
   */
  PlatformBinary = 'platform-binary',
  /** Positive (install policy): an independent cited source names the package. */
  Cited = 'cited',
  /** Positive (install policy): the repository exists, declares the package and is known to the insights source. */
  RepositoryVerified = 'repository-verified',
  /** Install policy: the repository's OpenSSF Scorecard — positive at or above `scorecardCaution`, a caution below. */
  Scorecard = 'scorecard',
  /** Install policy: the repository's stars — positive at or above `starsPositive`, a caution below `starsCaution`. */
  Stars = 'stars',
}

/** Which rule set a verdict is judged by. */
export enum PackagePolicy {
  /** The original rules: is the named package the genuine one (drafting, materials, init). */
  Drafting = 'drafting',
  /** Stricter rules before an agent installs a package: an aged, clean, vouched release (`chosen`). */
  Install = 'install',
}

/** How severe an advisory is, normalised across sources. */
export enum AdvisorySeverity {
  Low = 'low',
  Moderate = 'moderate',
  High = 'high',
  Critical = 'critical',
  /** The source states none — the install policy counts it as moderate, a lock audit as high. */
  Unknown = 'unknown',
}

/** What a lock audit concludes about one installed entry. */
export enum LockEntryVerdict {
  /** No advisory, not malicious. */
  Clean = 'clean',
  /** Only low or moderate advisories, or a release younger than `minReleaseAgeDays`. */
  Caution = 'caution',
  /** Malicious, or an advisory of high, critical or unknown severity. */
  Blocking = 'blocking',
  /** A source could not be asked: never installable. */
  Unknown = 'unknown',
}

/** How a reason weighs on the verdict. */
export enum ReasonEffect {
  /** The verdict cannot be genuine. */
  Blocking = 'blocking',
  /** Worth knowing; blocks only in the combinations the rules name. */
  Caution = 'caution',
  /** Speaks for the package. */
  Positive = 'positive',
}

/**
 * The weight of every reason. The young + low-downloads + install-scripts combination blocks as a
 * whole while each part alone is a caution; the verdict records the combination by listing all three.
 */
export const PACKAGE_REASON_EFFECTS: Readonly<Record<PackageReason, ReasonEffect>> = Object.freeze({
  [PackageReason.NotFound]: ReasonEffect.Blocking,
  [PackageReason.Unavailable]: ReasonEffect.Blocking,
  [PackageReason.Holding]: ReasonEffect.Blocking,
  [PackageReason.Unpublished]: ReasonEffect.Blocking,
  [PackageReason.Lookalike]: ReasonEffect.Blocking,
  [PackageReason.CopiedDescription]: ReasonEffect.Blocking,
  [PackageReason.RepositoryMismatch]: ReasonEffect.Blocking,
  [PackageReason.Deprecated]: ReasonEffect.Caution,
  [PackageReason.Young]: ReasonEffect.Caution,
  [PackageReason.LowDownloads]: ReasonEffect.Caution,
  [PackageReason.InstallScripts]: ReasonEffect.Caution,
  [PackageReason.NoRepository]: ReasonEffect.Caution,
  [PackageReason.Provenance]: ReasonEffect.Positive,
  [PackageReason.Popular]: ReasonEffect.Positive,
  [PackageReason.NoAgedRelease]: ReasonEffect.Blocking,
  [PackageReason.Malicious]: ReasonEffect.Blocking,
  [PackageReason.Vulnerable]: ReasonEffect.Blocking,
  [PackageReason.Unvouched]: ReasonEffect.Blocking,
  [PackageReason.LicenseNotAllowed]: ReasonEffect.Blocking,
  [PackageReason.PlatformBinary]: ReasonEffect.Blocking,
  [PackageReason.Cited]: ReasonEffect.Positive,
  [PackageReason.RepositoryVerified]: ReasonEffect.Positive,
  [PackageReason.Scorecard]: ReasonEffect.Positive,
  [PackageReason.Stars]: ReasonEffect.Positive,
})

/** The order reasons are listed in: blocking first, then cautions, then positives. */
export const REASON_EFFECT_ORDER: readonly ReasonEffect[] = Object.freeze([
  ReasonEffect.Blocking, ReasonEffect.Caution, ReasonEffect.Positive,
])

/** The defaults every inspector starts from; `createPackageInspector({ thresholds })` overrides any. */
export const DEFAULT_INSPECTOR_THRESHOLDS: Readonly<PackageInspectorThresholds> = Object.freeze({
  lookalikeRatio: 100,
  copiedRatio: 10,
  minTargetDownloads: 10_000,
  popularDownloads: 1_000_000,
  lowDownloads: 1_000,
  youngDays: 30,
  maxDescriptionChecks: 3,
  nearDistance: 2,
  installYoungDays: 90,
  vouchDownloads: 10_000,
  vouchAgeDays: 90,
  maxReleaseTries: 5,
  maxDateLookups: 8,
  maxTreeLookups: 40,
  scorecardCaution: 5,
  starsPositive: 1_000,
  starsCaution: 20,
})

/** The install policy's default release age: a release younger than this many days is never chosen. */
export const DEFAULT_MIN_RELEASE_AGE_DAYS = 7

/**
 * The licenses the install policy admits by default (SPDX ids, compared case-insensitively). An
 * expression passes when an `OR` branch or every `AND` operand is in the list.
 */
export const DEFAULT_ALLOWED_LICENSES: readonly string[] = Object.freeze([
  'MIT', 'ISC', 'BSD-2-Clause', 'BSD-3-Clause', 'Apache-2.0', 'MPL-2.0',
])

/** The rank of each severity; `Unknown` ranks with `Moderate` in the install policy and `High` in a lock audit. */
export const ADVISORY_SEVERITY_RANK: Readonly<Record<AdvisorySeverity, number>> = Object.freeze({
  [AdvisorySeverity.Low]: 1,
  [AdvisorySeverity.Moderate]: 2,
  [AdvisorySeverity.High]: 3,
  [AdvisorySeverity.Critical]: 4,
  [AdvisorySeverity.Unknown]: 0,
})

/** How many lock entries `auditLock` dates at once. */
export const DEFAULT_AUDIT_CONCURRENCY = 4

/** The `side` of a package that runs in the browser — its native builds matter to the build machine only. */
export const BROWSER_SIDE = 'browser'

/** How many of a tree's packages are asked about at once. */
export const DEFAULT_TREE_CONCURRENCY = 6

/** How many packages `inspectAll` inspects at once by default. */
export const DEFAULT_INSPECT_CONCURRENCY = 3

/** The shortest normalised description the copied-description rule compares; shorter ones are too generic. */
export const MIN_COPIED_DESCRIPTION = 12

export const DAY_MS = 86_400_000

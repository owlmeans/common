/** A semantic version's parts. */
export interface PackageSemver {
  major: number
  minor: number
  patch: number
  /** The prerelease identifiers (`['rc', '1']` of `1.0.0-rc.1`); empty for a release. */
  prerelease: string[]
}

/** Semantic versions: parsing and precedence. Pure. */
export interface PackageVersionHelper {
  /** The parts of `version` (a leading `v` and build metadata ignored); `null` when it is not a semantic version. */
  parse: (version: string) => PackageSemver | null
  /** Precedence: negative when `a` comes before `b`; a version that cannot be parsed comes before every one that can. */
  compare: (a: string, b: string) => number
  /** A prerelease, or not a semantic version at all — never a release to choose. */
  prerelease: (version: string) => boolean
}

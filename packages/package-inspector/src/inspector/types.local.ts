import type {
  PackageAdvisories, PackageAdvisory, PackageChosenVersion, PackageCoordinate, PackageFacts, PackageFinding, PackageInsights,
  PackageInspectorThresholds, PackageInstallFacts, PackageLockAudit, PackageRegistry, PackageVersionInsight,
  RepositoryManifest,
} from '../types.js'

/** The source a judgement is asking right now — named in the `unavailable` finding when it throws. */
export interface SourceTrack {
  source: string
}

/** The advisory and insights sources an inspector asks, shared by the install rules and the lock audit. */
export interface InspectorSources {
  /** At least one advisory source (the registry's own or a database) is wired. */
  hasAdvisories: boolean
  /** Every advisory each wired source reports for the batch, merged by id and coordinate. */
  advisories: (batch: PackageCoordinate[], track: SourceTrack) => Promise<PackageAdvisory[]>
  insights: PackageInsights | null
  /** A release's insight, asked once per `cache`. */
  insight: (name: string, version: string, track: SourceTrack, cache: Map<string, PackageVersionInsight | null>) => Promise<PackageVersionInsight | null>
}

export interface InspectorSourcesDeps {
  registry: PackageRegistry
  advisories: PackageAdvisories | null
  insights: PackageInsights | null
}

export interface InstallRulesDeps {
  registry: PackageRegistry
  sources: InspectorSources
  thresholds: Readonly<PackageInspectorThresholds>
  now: () => number
  minReleaseAgeDays: number
  trusted: readonly string[]
  licenses: readonly string[]
}

/** What the drafting part of a judgement read, handed to the install rules. */
export interface InstallJudgeInput {
  name: string
  facts: PackageFacts
  weekly: number
  popular: boolean
  /** The repository's own manifest; `null` when undeclared, unreadable or its host failed. */
  manifest: RepositoryManifest | null
  /** The repository-mismatch rule fired. */
  mismatch: boolean
  sources: string[]
}

export interface InstallJudgement {
  findings: PackageFinding[]
  chosen?: PackageChosenVersion
  install: PackageInstallFacts
}

/** The install policy's rules over the drafting judgement's reads. */
export interface InstallRules {
  judge: (input: InstallJudgeInput, track: SourceTrack) => Promise<InstallJudgement>
}

export interface LockAuditDeps {
  registry: PackageRegistry
  sources: InspectorSources
  now: () => number
  minReleaseAgeDays: number
  concurrency: number
}

/** The transitive audit behind `PackageInspector.auditLock`. */
export interface LockAudit {
  audit: (entries: PackageCoordinate[]) => Promise<PackageLockAudit[]>
}


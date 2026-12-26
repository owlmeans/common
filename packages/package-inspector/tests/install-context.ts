import { PackageRegistryError, PackageSourceError } from '../src/index.js'
import type {
  PackageAdvisories, PackageAdvisory, PackageCoordinate, PackageInsights, PackageProjectInsight, PackageRegistry, PackageVersionFacts,
  PackageVersionInsight,
} from '../src/index.js'
import { makeRecordedRegistry } from './context.js'
import type { RecordedPackage, RecordedRegistry } from './context.js'

/** A package as a registry answered for it, with its version list and the registry's own advisories. */
export interface RecordedRelease extends RecordedPackage {
  versions?: PackageVersionFacts[]
  /** The version list was read from a document too large for the dates. */
  partial?: boolean
  /** What its releases need: names, and the optional ones. */
  needs?: { dependencies?: string[], optional?: string[] }
  /** The registry's own advisories, per version. */
  own?: Record<string, Array<Omit<PackageAdvisory, 'affects' | 'source'>>>
}

export interface InstallRegistryOptions {
  /** One member answering with the registry's outage error. */
  failing?: keyof PackageRegistry
  /** Members the registry does not have. */
  without?: Array<keyof PackageRegistry>
  trusted?: readonly string[]
}

/** The recorded registry with the install policy's members over the same records. */
export const makeInstallRegistry = (records: Record<string, RecordedRelease>, options: InstallRegistryOptions = {}): RecordedRegistry => {
  const base = makeRecordedRegistry(records, options.failing)
  const fail = (member: string, subject: string): void => {
    base.calls.push(`${member}:${subject}`)
    if (options.failing === member) throw new PackageRegistryError(`recorded:${member}:${subject}:503`)
  }
  const registry: RecordedRegistry = {
    ...base,
    versions: async name => {
      fail('versions', name)
      const record = records[name]
      if (record?.facts == null || record.versions == null) return null
      return { name, latest: record.facts.latest, versions: record.versions, ...(record.partial === true ? { partial: true } : {}) }
    },
    advisories: async batch => {
      fail('advisories', batch.map(entry => `${entry.name}@${entry.version ?? '*'}`).join(','))
      return batch.flatMap(entry => entry.version == null ? [] : (records[entry.name]?.own?.[entry.version] ?? [])
        .map(advisory => ({ ...advisory, source: 'recorded', affects: { name: entry.name, version: entry.version } })))
    },
    relations: async (name, version) => {
      fail('relations', `${name}@${version ?? 'latest'}`)
      const record = records[name]
      return record == null ? null
        : { name, version: version ?? record.facts?.latest ?? '1.0.0', dependencies: record.needs?.dependencies ?? [], optional: record.needs?.optional ?? [] }
    },
    ...(options.trusted != null ? { trustedInstallScripts: options.trusted } : {}),
  }
  for (const member of options.without ?? []) delete (registry as Partial<RecordedRegistry>)[member]

  return registry
}

/** One advisory as an advisory database recorded it, with the versions it affects (`*` for every one). */
export interface RecordedAdvisory extends Omit<PackageAdvisory, 'affects' | 'source'> {
  package: string
  versions: string[] | '*'
}

export interface RecordedAdvisories extends PackageAdvisories {
  asked: PackageCoordinate[][]
}

/** An advisory database answering from recorded advisories; `failing` makes it an outage. */
export const makeRecordedAdvisories = (recorded: RecordedAdvisory[], failing = false): RecordedAdvisories => {
  const asked: PackageCoordinate[][] = []
  return {
    id: 'recorded-db',
    asked,
    query: async batch => {
      asked.push(batch)
      if (failing) throw new PackageSourceError('recorded-db:query:batch:503')
      return batch.flatMap(entry => recorded
        .filter(advisory => advisory.package === entry.name
          && (entry.version == null || advisory.versions === '*' || advisory.versions.includes(entry.version)))
        // A coordinate without a version is answered by id alone, as a batch database does.
        .map(({ package: _name, versions: _versions, ...advisory }) => entry.version == null
          ? { id: advisory.id, source: 'recorded-db', severity: advisory.severity, malicious: advisory.malicious, affects: { name: entry.name } }
          : { ...advisory, source: 'recorded-db', affects: { name: entry.name, version: entry.version } }))
    },
  }
}

export interface RecordedInsights extends PackageInsights {
  calls: string[]
}

/** An insights source answering from recorded releases (`name@version`) and projects. */
export const makeRecordedInsights = (
  versions: Record<string, PackageVersionInsight>, projects: Record<string, PackageProjectInsight>, failing = false,
): RecordedInsights => {
  const calls: string[] = []
  return {
    id: 'recorded-insights',
    calls,
    version: async (name, version) => {
      calls.push(`version:${name}@${version}`)
      if (failing) throw new PackageSourceError(`recorded-insights:version:${name}@${version}:503`)
      return versions[`${name}@${version}`] ?? null
    },
    project: async id => {
      calls.push(`project:${id}`)
      if (failing) throw new PackageSourceError(`recorded-insights:project:${id}:503`)
      return projects[id] ?? null
    },
  }
}

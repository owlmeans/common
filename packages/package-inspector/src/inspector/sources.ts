import { ADVISORY_SEVERITY_RANK } from '../consts.js'
import type { PackageAdvisory } from '../types.js'
import type { InspectorSources, InspectorSourcesDeps } from './types.local.js'

export const makeInspectorSources = (deps: InspectorSourcesDeps): InspectorSources => {
  const { registry, advisories, insights } = deps
  const ownAdvisories = registry.advisories

  const keyOf = (advisory: PackageAdvisory): string =>
    `${advisory.id}\u0000${advisory.affects.name}\u0000${advisory.affects.version ?? ''}`

  /** Two reports of one advisory: the higher known severity, malicious if either says so, every alias. */
  const merge = (a: PackageAdvisory, b: PackageAdvisory): PackageAdvisory => {
    const severity = ADVISORY_SEVERITY_RANK[b.severity] > ADVISORY_SEVERITY_RANK[a.severity] ? b.severity : a.severity
    const aliases = [...new Set([...a.aliases ?? [], ...b.aliases ?? []])].filter(alias => alias !== a.id)
    const sources = [...new Set([...a.source.split('+'), b.source])].join('+')

    return {
      ...a, source: sources, severity, malicious: a.malicious || b.malicious,
      ...(a.title == null && b.title != null ? { title: b.title } : {}),
      ...(a.url == null && b.url != null ? { url: b.url } : {}),
      ...(a.range == null && b.range != null ? { range: b.range } : {}),
      ...(aliases.length > 0 ? { aliases } : {}),
    }
  }

  const gather: InspectorSources['advisories'] = async (batch, track) => {
    const merged = new Map<string, PackageAdvisory>()
    const add = (found: PackageAdvisory[]): void => {
      for (const advisory of found) {
        const key = keyOf(advisory)
        const known = merged.get(key)
        merged.set(key, known != null ? merge(known, advisory) : advisory)
      }
    }
    if (advisories != null) {
      track.source = `the ${advisories.id} advisories`
      add(await advisories.query(batch))
    }
    if (ownAdvisories != null) {
      track.source = `the ${registry.id} advisories`
      add(await ownAdvisories(batch))
    }

    return [...merged.values()]
  }

  const insight: InspectorSources['insight'] = async (name, version, track, cache) => {
    if (insights == null) {
      return null
    }
    const key = `${name}@${version}`
    if (cache.has(key)) {
      return cache.get(key) ?? null
    }
    track.source = `the ${insights.id} insights`
    const found = await insights.version(name, version)
    cache.set(key, found)

    return found
  }

  return { hasAdvisories: advisories != null || ownAdvisories != null, advisories: gather, insights, insight }
}

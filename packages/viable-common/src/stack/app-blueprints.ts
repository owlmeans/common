import { APP_BLUEPRINTS_EXTRA_MAX } from './app-blueprints/consts.js'
import type { AppBlueprintsEntry, AppBlueprintsHelper, AppBlueprintsRef, BlueprintPick } from './app-blueprints/types.js'

export const createAppBlueprintsHelper = (): AppBlueprintsHelper => {
  const byApp = (one: AppBlueprintsRef, other: AppBlueprintsRef): number =>
    one.app < other.app ? -1 : one.app > other.app ? 1 : 0

  const pickOf = (pick: BlueprintPick): BlueprintPick => ({
    blueprint: pick.blueprint,
    ...(pick.case != null ? { case: pick.case } : {}),
    ...(pick.botPlatforms != null && pick.botPlatforms.length > 0 ? { botPlatforms: [...pick.botPlatforms].sort() } : {}),
  })

  const keyOf = (pick: BlueprintPick): string => `${pick.blueprint}/${pick.case ?? ''}`

  const entryOf: AppBlueprintsHelper['entryOf'] = (entries, app) => entries?.find(entry => entry.app === app)

  const samePick: AppBlueprintsHelper['samePick'] = (one, other) =>
    one == null || other == null ? one == null && other == null : keyOf(one) === keyOf(other)

  const isProjects: AppBlueprintsHelper['isProjects'] = (own, project) => own != null && samePick(own, project)
    && ((project?.botPlatforms ?? []).length === 0 || (own.botPlatforms ?? []).every(platform => project!.botPlatforms!.includes(platform)))

  const isEmpty: AppBlueprintsHelper['isEmpty'] = entry => entry.own == null && (entry.extra ?? []).length === 0

  const inForce: AppBlueprintsHelper['inForce'] = levels => {
    const found = new Map<string, AppBlueprintsEntry>()
    for (const level of levels) {
      for (const entry of level?.appBlueprints ?? []) {
        if (!found.has(entry.app)) found.set(entry.app, entry)
      }
    }

    return [...found.values()].sort(byApp)
  }

  const refOf: AppBlueprintsHelper['refOf'] = entries => (entries ?? [])
    .filter(entry => !isEmpty(entry))
    .map(entry => ({
      app: entry.app,
      ...(entry.own != null ? { own: pickOf(entry.own) } : {}),
      ...((entry.extra ?? []).length > 0 ? { extra: entry.extra!.map(pickOf) } : {}),
    }))
    .sort(byApp)

  const normalize: AppBlueprintsHelper['normalize'] = (entries, { apps, project } = {}) => {
    const seen = new Set<string>()

    return (entries ?? []).flatMap(entry => {
      if (seen.has(entry.app) || (apps != null && !apps.includes(entry.app))) return []
      seen.add(entry.app)

      const own = entry.own != null && !isProjects(entry.own, project) ? entry.own : undefined
      const taken = new Set([own ?? project].flatMap(pick => pick != null ? [keyOf(pick)] : []))
      const extra = (entry.extra ?? []).filter(pick => {
        if (taken.has(keyOf(pick))) return false
        taken.add(keyOf(pick))

        return true
      }).slice(0, APP_BLUEPRINTS_EXTRA_MAX)
      const { own: _own, extra: _extra, ...rest } = entry

      return [{ ...rest, ...(own != null ? { own } : {}), ...(extra.length > 0 ? { extra } : {}) } as typeof entry]
    })
  }

  const rename: AppBlueprintsHelper['rename'] = (entries, from, to) => entries.flatMap(entry => {
    if (entry.app !== from) return entry.app === to ? [] : [entry]

    return to != null ? [{ ...entry, app: to }] : []
  })

  const hashOf: AppBlueprintsHelper['hashOf'] = entries => {
    const refs = refOf(entries)
    if (refs.length === 0) return ''

    const text = refs.map(ref => [
      ref.app,
      ...[ref.own, ...[...(ref.extra ?? [])].sort((one, other) => keyOf(one) < keyOf(other) ? -1 : 1)]
        .map(pick => pick != null ? `${keyOf(pick)}@${(pick.botPlatforms ?? []).join(',')}` : '-'),
    ].join('|')).join(';')
    let hash = 0x811c9dc5
    for (let at = 0; at < text.length; at += 1) {
      hash ^= text.charCodeAt(at)
      hash = Math.imul(hash, 0x01000193) >>> 0
    }

    return hash.toString(16).padStart(8, '0')
  }

  return { entryOf, samePick, isProjects, isEmpty, inForce, refOf, normalize, rename, hashOf }
}

export const appBlueprintsHelper = createAppBlueprintsHelper()

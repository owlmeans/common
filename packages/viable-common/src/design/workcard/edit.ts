import { validateHelper } from '@owlmeans/planning'
import { appMapHelper } from '../../topology/apps.js'
import type { AppMap } from '../../topology/apps/types.js'
import { recordUtils } from '../../utils/record.js'
import { WorkcardDesignSchema } from '../schemas.js'
import type { WorkcardDesign } from '../types.js'
import type { WorkcardDesignEditHelper } from './types.js'

/** A person's edit of a whole design, checked without the engine — see `WorkcardDesignHelper.validateEdit`. */
export const createWorkcardDesignEditHelper = (): WorkcardDesignEditHelper => {
  const listOf = <T>(value: T[] | undefined | null): T[] => Array.isArray(value) ? value : []

  /** Every string leaf of a JSON value, keyed by its path. */
  const leavesOf = (value: unknown, path: string, into: Map<string, string>): Map<string, string> => {
    if (typeof value === 'string') {
      into.set(path, value)
    } else if (Array.isArray(value)) {
      value.forEach((entry, index) => leavesOf(entry, `${path}[${index}]`, into))
    } else if (recordUtils.isRecord(value)) {
      for (const [key, entry] of Object.entries(value)) leavesOf(entry, path === '' ? key : `${path}.${key}`, into)
    }
    return into
  }

  /** The paths a design names, in its own lists (the order of `designPaths`, duplicates kept). */
  const pathsOf = (design: WorkcardDesign): string[] => [
    ...listOf(design.screens).map(entry => entry.path),
    ...listOf(design.components).flatMap(entry => [entry.path, entry.viewModelPath]),
    ...listOf(design.types).map(entry => entry.path),
    ...listOf(design.resources).map(entry => entry.path),
    ...listOf(design.models).map(entry => entry.path),
    ...listOf(design.api).map(entry => entry.path),
    ...listOf(design.stores).map(entry => entry.path),
  ].filter((path): path is string => typeof path === 'string' && path !== '')

  /** Every reference of a design that names nothing it can resolve, as `ref:<kind>:<value>`. */
  const danglingOf = (design: WorkcardDesign, map: AppMap): Set<string> => {
    const dangling = new Set<string>()
    const screens = new Set(listOf(design.screens).map(screen => screen.name))
    const components = new Set(listOf(design.components).map(component => component.name))
    const entities = new Set([
      ...listOf(design.entities).map(entity => entity.name),
      ...listOf(design.types).map(type => type.entity),
    ])
    const entity = (name: unknown): void => {
      if (typeof name === 'string' && name !== '' && !entities.has(name)) dangling.add(`ref:entity:${name}`)
    }
    const area = (key: unknown): void => {
      if (typeof key === 'string' && key !== '' && !appMapHelper.hasArea(map, key)) dangling.add(`ref:area:${key}`)
    }
    const app = (name: unknown): void => {
      if (typeof name === 'string' && name !== '' && appMapHelper.app(map, name) == null) dangling.add(`ref:app:${name}`)
    }

    area(design.area)
    listOf(design.areas).forEach(area)
    for (const screen of listOf(design.screens)) {
      area(screen.area)
      for (const name of listOf(screen.components)) {
        if (!components.has(name)) dangling.add(`ref:component:${name}`)
      }
    }
    for (const component of listOf(design.components)) {
      if (typeof component.screen === 'string' && component.screen !== '' && !screens.has(component.screen)) {
        dangling.add(`ref:screen:${component.screen}`)
      }
      listOf(component.entities).forEach(entity)
      app(component.app)
    }
    listOf(design.resources).forEach(resource => entity(resource.entity))
    listOf(design.models).forEach(model => listOf(model.entities).forEach(entity))
    for (const api of listOf(design.api)) {
      entity(api.entity)
      app(api.app)
    }
    for (const store of listOf(design.stores)) {
      entity(store.entity)
      app(store.app)
    }

    return dangling
  }

  /**
   * A person's edit of a whole design, checked without the engine — see `WorkcardDesignHelper.validateEdit`.
   * Only what the edit changed is held against it: a duplicate or a dangling reference the design already had
   * passes.
   */
  const validate: WorkcardDesignEditHelper['validate'] = (before, after, options = {}) => {
    if (!recordUtils.isRecord(after)) {
      return { problems: ['body'], texts: [] }
    }
    try {
      validateHelper.assertSchema(WorkcardDesignSchema, after)
    } catch (error) {
      return { problems: [`schema:${error instanceof Error ? error.message : String(error)}`], texts: [] }
    }

    const next = after as unknown as WorkcardDesign
    const problems: string[] = []
    if (next.version !== before.version) problems.push('version')
    if (next.code !== before.code) problems.push('code')

    const seen = new Set<string>()
    const repeated = new Set<string>()
    for (const path of pathsOf(next)) {
      if (seen.has(path)) repeated.add(path)
      seen.add(path)
    }
    const old = pathsOf(before)
    for (const path of repeated) {
      if (old.indexOf(path) === old.lastIndexOf(path)) problems.push(`path-duplicate:${path}`)
    }
    if (options.built === true) {
      for (const path of new Set(old)) {
        if (!seen.has(path)) problems.push(`path-renamed:${path}`)
      }
    }

    const map = appMapHelper.of({ apps: options.apps ?? null })
    const had = danglingOf(before, map)
    for (const reference of danglingOf(next, map)) {
      if (!had.has(reference)) problems.push(reference)
    }

    const previous = leavesOf(before, '', new Map())
    const texts = [...leavesOf(next, '', new Map()).entries()]
      .filter(([path, text]) => text.trim() !== '' && previous.get(path) !== text && path !== 'provenance.designedAt')
      .map(([, text]) => text)

    return { problems, texts: [...new Set(texts)] }
  }

  return { validate }
}

export const workcardDesignEditHelper = createWorkcardDesignEditHelper()

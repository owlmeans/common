import { logger } from '@owlmeans/log'
import { DEFAULT_TREE_CONCURRENCY } from '../consts.js'
import { packagePlatformHelper } from '../platforms.js'
import type { PackageRelations } from '../types.js'
import type { PackageTree, PackageTreeDeps, PackageTreeNode } from './types.local.js'

const log = logger('package-inspector')

/**
 * The packages an installer brings with a release — its optional ones are installed like the rest, only the
 * builds of single platforms are not asked about — breadth first and at most `maxLookups` of them. The inspected
 * release is asked by its version, each package below it by its latest one: which native builds a package
 * ships hardly changes between releases, and the lockfile audit after an install reads the real tree. A
 * package the registry cannot answer for is left out.
 */
export const makePackageTree = ({ registry, maxLookups }: PackageTreeDeps): PackageTree => {
  const read = async (name: string, version?: string): Promise<PackageRelations | null> => {
    try {
      return await registry.relations?.(name, version) ?? null
    } catch (error) {
      log.debug('Package relations unreadable', { registry: registry.id, name, error })
      return null
    }
  }

  const bound: PackageTree['bound'] = async (name, version) => {
    if (registry.relations == null) return null
    const seen = new Set([name])
    let level: PackageTreeNode[] = [{ path: [name], ...(version != null ? { version } : {}) }]
    let left = maxLookups
    while (level.length > 0 && left > 0) {
      const asked = level.slice(0, left)
      left -= asked.length
      const next: PackageTreeNode[] = []
      for (let at = 0; at < asked.length; at += DEFAULT_TREE_CONCURRENCY) {
        const batch = asked.slice(at, at + DEFAULT_TREE_CONCURRENCY)
        const answers = await Promise.all(batch.map(node => read(node.path[node.path.length - 1]!, node.version)))
        for (const [index, relations] of answers.entries()) {
          if (relations == null) continue
          const { path } = batch[index]!
          const build = packagePlatformHelper.boundBuild(relations.optional)
          if (build != null) return { path, build }
          for (const dependency of [...relations.dependencies, ...relations.optional]) {
            if (seen.has(dependency) || packagePlatformHelper.isBuild(dependency)) continue
            seen.add(dependency)
            next.push({ path: [...path, dependency] })
          }
        }
      }
      level = next
    }

    return null
  }

  return { bound }
}

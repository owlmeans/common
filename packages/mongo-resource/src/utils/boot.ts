import { logger } from '@owlmeans/log'
import { DEF_MIGRATION_POLL, DEF_MIGRATION_WAIT } from '../consts.js'
import { INDEX_BUILD_RUNNING, NAMESPACE_EXISTS } from './consts.local.js'
import type { MongoBootUtils } from './boot/types.js'

const log = logger('mongo-resource')

export const createMongoBootUtils = (): MongoBootUtils => {
  const codeOf = (error: unknown): number | undefined => (error as { code?: number } | null)?.code

  const whenFree = async <T>(change: () => Promise<T>): Promise<T> => {
    const deadline = Date.now() + DEF_MIGRATION_WAIT
    for (let waited = false; ; waited = true) {
      try {
        return await change()
      } catch (error) {
        if (codeOf(error) !== INDEX_BUILD_RUNNING || Date.now() >= deadline) throw error
        if (!waited) log.debug('Wait for an index another process builds')
        await new Promise(resolve => setTimeout(resolve, DEF_MIGRATION_POLL))
      }
    }
  }

  return { whenFree, isPresent: error => codeOf(error) === NAMESPACE_EXISTS }
}

export const mongoBootUtils = createMongoBootUtils()

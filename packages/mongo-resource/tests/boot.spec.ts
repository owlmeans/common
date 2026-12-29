import { afterAll, describe, expect, test } from 'bun:test'
import { cleanupHelper } from '@owlmeans/test-integration'
import type { DbConfig, ResourceRecord } from '@owlmeans/resource'
import { makeMongoResource } from '../src/index.js'
import type { MongoResource } from '../src/index.js'
import { mongoBootUtils } from '../src/utils/boot.js'
import { INDEX_BUILD_RUNNING } from '../src/utils/consts.local.js'
import { makeMongoLifeCycleUtils } from '../src/utils/life-cycle.js'
import { getTestEnv } from './context.js'

const env = getTestEnv()
const it = env.gate.skip ? test.skip : test

afterAll(async () => { await cleanupHelper.runCleanups() })

/** Enough for an index build to last, and a start of the processes one after the other inside it. */
const RECORDS = 60_000
const STAGGER_MS = 15

const failure = (code: number): Error => Object.assign(new Error(`code ${code}`), { code })

describe('@owlmeans/mongo-resource — booting beside others', () => {
  test('a change waits for the index another process builds, and for nothing else', async () => {
    let tries = 0
    expect(await mongoBootUtils.whenFree(async () => {
      if (++tries < 3) throw failure(INDEX_BUILD_RUNNING)
      return 'changed'
    })).toBe('changed')
    expect(tries).toBe(3)

    tries = 0
    await expect(mongoBootUtils.whenFree(async () => { tries++; throw failure(13) })).rejects.toThrow('code 13')
    expect(tries).toBe(1)
  })

  it('many processes prepare the same collection at once, a new one and one with records', async () => {
    const { MongoClient } = await import('mongodb')
    const resourceOf = (): MongoResource<ResourceRecord> => {
      const resource = makeMongoResource<ResourceRecord, MongoResource<ResourceRecord>>('boot-race')
      resource.schema = { type: 'object', properties: { id: { type: 'string', nullable: true }, code: { type: 'string' } }, required: [] } as never
      resource.index('code', { code: 1 }, { unique: true })
      resource.index('by-code-id', { code: 1, _id: -1 })

      return resource
    }
    const clients = await Promise.all(Array.from({ length: 8 }, async () => await new MongoClient(env.gate.env.MONGO_URL as string).connect()))
    try {
      const collection = clients[0]!.db(env.dbName).collection('boot-race')
      const boot = async (): Promise<void> => {
        await Promise.all(clients.map(async (client, index) => {
          await new Promise(resolve => setTimeout(resolve, index * STAGGER_MS))
          await makeMongoLifeCycleUtils(client.db(env.dbName)).initializeCollection({} as DbConfig, resourceOf())
        }))
        expect((await collection.indexes()).map(({ name }) => name).toSorted()).toEqual(['_id_', 'by-code-id', 'code'])
      }
      await boot()
      // One that holds records takes a while to index, and is altered by the next process meanwhile.
      await collection.drop()
      await collection.insertMany(Array.from({ length: RECORDS }, (_, n) => ({ code: `c${n}` })))
      await boot()
    } finally {
      await Promise.all(clients.map(async client => { await client.close() }))
    }
  }, 60_000)
})

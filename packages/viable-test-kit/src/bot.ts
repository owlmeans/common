import { BotTransport } from '@owlmeans/bot'
import { makeBotMockHelper } from '@owlmeans/server-bot/mock'
import { TEST_BOT_POLL_MS, TEST_BOT_WAIT_MS } from './bot/consts.js'
import type { TestBotKit, TestBotSurface } from './bot/types.js'

export const createTestBotKit = (): TestBotKit => {
  const through: TestBotKit['through'] = (client, protocols): TestBotSurface => {
    const activity: TestBotSurface['activity'] = async (connection, limit) => await client.call(protocols.activity.list, {
      query: { ...(connection != null ? { connection } : {}), ...(limit != null ? { limit } : {}) },
    })

    const waitForActivity: TestBotSurface['waitForActivity'] = async (match, opts = {}) => {
      const deadline = Date.now() + (opts.timeoutMs ?? TEST_BOT_WAIT_MS)
      for (;;) {
        const found = (await activity(opts.connection)).find(match)
        if (found != null) return found
        if (Date.now() >= deadline) {
          throw new Error(`no matching bot activity within ${opts.timeoutMs ?? TEST_BOT_WAIT_MS} ms`)
        }
        await new Promise(resolve => setTimeout(resolve, opts.intervalMs ?? TEST_BOT_POLL_MS))
      }
    }

    return {
      connect: async input => await client.call(protocols.connection.save, { body: { ...input, transport: BotTransport.Mock } }),
      simulate: async (connection, input) => await client.call(protocols.connection.simulate, { params: { id: connection }, body: input }),
      activity,
      waitForActivity,
    }
  }

  return {
    through,
    simulate: async (client, protocols, connection, input) => await through(client, protocols).simulate(connection, input),
    mock: plugins => makeBotMockHelper(plugins),
  }
}

export const testBotKit = createTestBotKit()

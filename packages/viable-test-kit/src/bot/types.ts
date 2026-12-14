import type {
  BotActivity, BotConnection, BotConnectionInput, BotSimulateInput, BotSimulateResult, BotSurfaceProtocols,
} from '@owlmeans/bot'
import type { BotPlatformPlugin } from '@owlmeans/server-bot'
import type { BotMockHelper } from '@owlmeans/server-bot/mock'
import type { TestApiClient } from '../api/types.js'

/** A connection as a test saves it — always on the mock transport. */
export interface TestBotConnectionInput extends Omit<BotConnectionInput, 'transport'> {}

export interface TestBotWaitOptions {
  /** Only this connection's activity. */
  connection?: string
  /** How long to wait; 10 s when absent. */
  timeoutMs?: number
  /** How often to look; 200 ms when absent. */
  intervalMs?: number
}

/** A predicate over one activity line. */
export interface TestBotActivityMatch {
  (activity: BotActivity): boolean
}

/** One app's bot surface, called as one persona. */
export interface TestBotSurface {
  /** Save a connection on the mock transport. */
  connect: (input: TestBotConnectionInput) => Promise<BotConnection>
  /** Feed a connection one message through the mock transport, as the platform would deliver it. */
  simulate: (connection: string, input: BotSimulateInput) => Promise<BotSimulateResult>
  /** The newest activity first — of one connection when named. */
  activity: (connection?: string, limit?: number) => Promise<BotActivity[]>
  /** The first activity line that matches, polled until the timeout. Throws when none came. */
  waitForActivity: (match: TestBotActivityMatch, opts?: TestBotWaitOptions) => Promise<BotActivity>
}

/** Bots under test: the app's mock-transport surface, and the in-process mock of a unit test. */
export interface TestBotKit {
  /** The bot surface of `protocols` (the app's managing tree), called through an api client. */
  through: (client: TestApiClient, protocols: BotSurfaceProtocols) => TestBotSurface
  /** `through(client, protocols).simulate(connection, input)`. */
  simulate: (
    client: TestApiClient, protocols: BotSurfaceProtocols, connection: string, input: BotSimulateInput,
  ) => Promise<BotSimulateResult>
  /** The `server-bot` mock transport over platform plugins, for a bot handler driven in process. */
  mock: (plugins: readonly BotPlatformPlugin[]) => BotMockHelper
}

import type { QueueAppend } from '@owlmeans/queue'

/** The producer context the part builds: its queues, and what it releases on close. */
export interface ProducerContext {
  jobs: QueueAppend['jobs']
  close: () => Promise<void>
}

/** The broker connection fields the redis service configures a connection from (the template's `parseValkeyUrl`). */
export interface BrokerAddress {
  host: string
  port: number
  user?: string
  secret?: string
  dbIndex?: string
}

/** The part of the redis service the part releases: its pooled clients. */
export interface RedisClients {
  clients: Record<string, { quit: () => Promise<unknown> } | undefined>
}

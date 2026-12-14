import type { JobEnvelope, QueueDeclaration } from '@owlmeans/queue'
import type { Config, Context } from '@owlmeans/redis-queue'
import { TestJobTimeout, TestKitMisconfigured } from './errors.js'
import { TEST_JOB_TIMEOUT_MS, TEST_JOBS_SERVICE, TEST_VALKEY_PREFIX_ENV, TEST_VALKEY_URL_ENV } from './jobs/consts.js'
import type { TestJobRequest, TestJobResult, TestJobRunOptions, TestJobsKit, TestJobsOptions } from './jobs/types.js'
import type { BrokerAddress, ProducerContext, RedisClients } from './jobs/types.local.js'

/**
 * The jobs part: a producer of the project's own queues, on the broker and key prefix of the test stack, so
 * the stack's worker takes what a test enqueues. The broker packages load on the first `run` only — a test
 * that never runs a job never opens a connection.
 */
export const createTestJobsKit = (opts: TestJobsOptions = {}): TestJobsKit => {
  const queues = new Map<string, QueueDeclaration>()
  let producer: Promise<ProducerContext> | null = null

  const use: TestJobsKit['use'] = declarations => {
    let added = false
    for (const queue of declarations) {
      if (queues.has(queue.name)) continue
      queues.set(queue.name, queue)
      added = true
    }
    // A context declares its queues once: the next run builds one that knows the new ones.
    if (added && producer != null) void close()
  }
  use(opts.queues ?? [])

  const declared: TestJobsKit['declared'] = () =>
    Object.fromEntries([...queues.values()].map(queue => [queue.name, [...queue.jobs]]))

  const setting = (given: string | undefined, name: string): string | undefined => {
    const value = given ?? process.env[name]?.trim()

    return value == null || value === '' ? undefined : value
  }

  const addressOf = (url: string): BrokerAddress => {
    let parsed: URL
    try {
      parsed = new URL(url)
    } catch {
      throw new TestKitMisconfigured(`${TEST_VALKEY_URL_ENV} is not a URL`)
    }
    const dbIndex = parsed.pathname.replace(/^\//, '')

    return {
      host: parsed.hostname,
      port: parsed.port !== '' ? Number(parsed.port) : 6379,
      ...(parsed.username !== '' ? { user: decodeURIComponent(parsed.username) } : {}),
      ...(parsed.password !== '' ? { secret: decodeURIComponent(parsed.password) } : {}),
      ...(dbIndex !== '' ? { dbIndex } : {}),
    }
  }

  /** A producer context exactly as the target's api builds one: the redis service, the declared queues. */
  const connect = async (): Promise<ProducerContext> => {
    const url = setting(opts.url, TEST_VALKEY_URL_ENV)
    if (url == null) throw new TestKitMisconfigured(`${TEST_VALKEY_URL_ENV} is not set — the project has no broker for its jobs`)
    const prefix = setting(opts.prefix, TEST_VALKEY_PREFIX_ENV)
    if (prefix == null) {
      throw new TestKitMisconfigured(`${TEST_VALKEY_PREFIX_ENV} is not set — jobs run against a test stack, whose worker consumes under its prefix`)
    }
    const address = addressOf(url)
    const [{ config, makeServerContext }, { appendRedis, DEFAULT_ALIAS: REDIS_ALIAS }, { declareQueue }, { appendRedisQueue }] =
      await Promise.all([
        import('@owlmeans/server-context'), import('@owlmeans/redis'), import('@owlmeans/queue'), import('@owlmeans/redis-queue'),
      ])
    const cfg = config<Config>(TEST_JOBS_SERVICE, {
      dbs: [{
        service: REDIS_ALIAS,
        alias: REDIS_ALIAS,
        host: address.host,
        port: address.port,
        ...(address.user != null ? { user: address.user } : {}),
        ...(address.secret != null ? { secret: address.secret } : {}),
        schema: prefix,
        ...(address.dbIndex != null ? { meta: { dbIndex: address.dbIndex } } : {}),
      }],
    })
    for (const queue of queues.values()) {
      declareQueue(cfg, queue.name, queue.jobs, {
        ...(queue.worker != null ? { worker: queue.worker } : {}),
        ...(queue.defaults != null ? { defaults: queue.defaults } : {}),
      })
    }
    const context = makeServerContext<Config, Context>(cfg)
    appendRedis(context)
    // A producer only: no queue is listened to, so this process never takes a job the stack's worker should.
    appendRedisQueue(context)
    context.configure()
    await context.init()
    const appended = context as unknown as ProducerContext
    const used = new Set<string>()

    return {
      jobs: (queue => {
        if (queue != null) used.add(queue)

        return appended.jobs(queue)
      }) as ProducerContext['jobs'],
      close: async () => {
        for (const queue of used) await appended.jobs(queue).close().catch(() => undefined)
        const redis = context.service(REDIS_ALIAS) as unknown as RedisClients
        for (const client of Object.values(redis.clients)) await client?.quit().catch(() => undefined)
      },
    }
  }

  const queueOf = (alias: string, named?: string): string => {
    if (queues.size === 0) {
      throw new TestKitMisconfigured('no job queues — give the project\'s registry: kit.jobs.use(queues) (its backend package\'s `queues`)')
    }
    const all = Object.entries(declared()).map(([name, jobs]) => `${name}: ${jobs.join(', ') || '-'}`).join('; ')
    const queue = named != null ? queues.get(named) : [...queues.values()].find(entry => entry.jobs.includes(alias))
    if (queue == null || !queue.jobs.includes(alias)) {
      throw new TestKitMisconfigured(`no queue${named != null ? ` "${named}"` : ''} declares the job "${alias}" (${all})`)
    }

    return queue.name
  }

  /** A queued entrypoint replies `{ value?, outcome?, error? }`; any other processor's return value is the value. */
  const isReply = (result: unknown): result is { value?: unknown, outcome?: string, error?: unknown } =>
    result != null && typeof result === 'object' && !Array.isArray(result)
    && Object.keys(result).every(key => key === 'value' || key === 'outcome' || key === 'error')

  const asError = (error: unknown): Error => error instanceof Error ? error : new Error(String(error))

  const run: TestJobsKit['run'] = async <T = unknown>(
    job: string | { alias: string }, request: TestJobRequest = {}, runOpts: TestJobRunOptions = {},
  ): Promise<TestJobResult<T>> => {
    const alias = typeof job === 'string' ? job : job?.alias
    if (typeof alias !== 'string' || alias === '') throw new TestKitMisconfigured('kit.jobs.run needs a job name (its protocol\'s alias)')
    const queue = queueOf(alias, runOpts.queue)
    const timeoutMs = runOpts.timeoutMs ?? opts.timeoutMs ?? TEST_JOB_TIMEOUT_MS
    const envelope: JobEnvelope = {
      alias,
      ...(request.params != null ? { params: request.params } : {}),
      ...(request.body !== undefined ? { body: request.body } : {}),
      ...(request.query != null ? { query: request.query } : {}),
      ...(request.headers != null ? { headers: request.headers } : {}),
      enqueuedAt: new Date().toISOString(),
    }

    let timer: NodeJS.Timeout | undefined
    const late = new Promise<never>((_resolve, reject) => {
      timer = setTimeout(() => {
        reject(new TestJobTimeout(`job "${alias}" on ${queue} did not end within ${timeoutMs} ms — is the stack's worker running?`))
      }, timeoutMs)
    })
    const work = async (): Promise<TestJobResult<T>> => {
      const jobs = (await (producer ??= connect())).jobs<JobEnvelope, unknown>(queue)
      const record = await jobs.create({ queue, name: alias, data: envelope })
      const { QueueTimeout } = await import('@owlmeans/queue')
      const id = record.id
      if (id == null) throw new Error(`the broker gave job "${alias}" no id`)
      const base = { id, queue, name: alias }
      try {
        const result = await jobs.wait(id, { timeout: timeoutMs })
        if (isReply(result) && result.error != null) return { ...base, state: 'failed', error: asError(result.error) }

        return isReply(result)
          ? {
              ...base,
              state: 'completed',
              ...(result.value !== undefined ? { value: result.value as T } : {}),
              ...(result.outcome != null ? { outcome: result.outcome } : {}),
            }
          : { ...base, state: 'completed', ...(result !== undefined ? { value: result as T } : {}) }
      } catch (error) {
        if (error instanceof QueueTimeout) {
          throw new TestJobTimeout(`job "${alias}" on ${queue} did not end within ${timeoutMs} ms — is the stack's worker running?`)
        }

        return { ...base, state: 'failed', error: asError(error) }
      }
    }
    try {
      return await Promise.race([work(), late])
    } catch (error) {
      // A broker that never answered: the next run connects afresh.
      if (error instanceof TestJobTimeout) await close()
      throw error
    } finally {
      clearTimeout(timer)
    }
  }

  const close: TestJobsKit['close'] = async () => {
    const open = producer
    producer = null
    if (open == null) return
    await (await open.catch(() => null))?.close()
  }

  return { use, run, declared, close }
}

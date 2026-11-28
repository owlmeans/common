import { assertContext, createService } from '@owlmeans/context'
import { ResilientError } from '@owlmeans/error'
import { DEFAULT_DB_ALIAS } from '@owlmeans/redis-resource'
import type { RedisDbService } from '@owlmeans/redis-resource'
import type { JobContext, JobProcessor, QueueHooks } from '@owlmeans/queue'
import type { CommonEntrypoint } from '@owlmeans/entrypoint'
import {
  DEFAULT_ALIAS, DEFAULT_ATTEMPTS, entrypointJobsOf, JobEventType, JobState, queueConfigOf,
  QueueNotListening, UnknownJobName
} from '@owlmeans/queue'
import { logThrottle, logger } from '@owlmeans/log'
import type { ConnectionOptions, Job, WorkerOptions } from 'bullmq'
import { DelayedError, Queue, UnrecoverableError, Worker } from 'bullmq'
import type { Config, Context, RedisQueueWorkerService } from './types.js'
import {
  DEFAULT_LOCK_DURATION, DEFAULT_MAX_STALLED_COUNT, DEFAULT_STALLED_INTERVAL, STALLED_FAILURE
} from './consts.js'
import { jobRecordHelper, queueConnectionHelper, queueScheduleHelper } from './utils/index.js'

const log = logger('redis-queue:worker')

/**
 * The consuming half.
 *
 * It binds one bullmq worker per queue named in `cfg.queue.listen` and dispatches by job name — to
 * a processor an application registered here, or to an entrypoint this process both serves and
 * listens to. A job name neither of them answers fails unrecoverably: nothing in this process can
 * ever run it, so retrying only moves the same failure further down the backlog. So does an
 * entrypoint job whose reply carries a refusal: it is a failed job (the refusal its reason), never a
 * completed one with an error inside.
 */
export const makeRedisQueueWorker = (
  alias: string = DEFAULT_ALIAS, dbAlias: string = DEFAULT_DB_ALIAS,
  serviceAlias: string = DEFAULT_DB_ALIAS
): RedisQueueWorkerService => {
  const location = `redis-queue-worker:${alias}`

  const processors = new Map<string, Map<string, JobProcessor<any, unknown>>>()
  const workers = new Map<string, Worker<unknown, unknown>>()
  const queues = new Map<string, Queue>()
  const aborts = new Map<string, AbortController>()

  let hooks: QueueHooks = {}
  let terminate: (() => void) | undefined

  const context = (): Context => assertContext<Config, Context>(service.ctx as Context, location)

  /** A hook is the application's business: a throwing one must not fail the job it reports on. */
  const report = (result: void | Promise<void> | undefined): void => {
    void Promise.resolve(result).catch(
      error => log.error('Queue hook failed', { worker: alias, error })
    )
  }

  /**
   * What a processor is handed.
   *
   * `touch` both reports progress and renews the lock. Only the second one matters to survival —
   * the broker judges liveness by the lock, and a processor that reported progress without
   * renewing would still be declared stalled and re-run somewhere else while it works.
   */
  const jobContext = <D>(
    queue: string, job: Job<D, unknown>, token: string | undefined, signal: AbortSignal,
    lockDuration: number
  ): JobContext<D> => ({
    id: job.id ?? '',
    name: job.name,
    queue,
    attempt: job.attemptsStarted,
    stalls: job.stalledCounter ?? 0,
    // bullmq stamps the job when it is added, outside its data: what a signed job's freshness is judged at.
    ...(Number.isFinite(job.timestamp) && job.timestamp > 0 ? { enqueuedAt: job.timestamp } : {}),
    data: job.data,
    signal,
    // bullmq stamps every run a scheduler produces with the scheduler's id.
    scheduled: queueScheduleHelper.scheduleIdOf(job.repeatJobKey),

    touch: async () => {
      await job.updateProgress(job.progress)
      if (token != null) {
        await job.extendLock(token, lockDuration)
      }
    },

    defer: async until => {
      if (token == null) throw new Error('Cannot defer an unlocked job')
      await job.moveToDelayed(until, token)
      throw new DelayedError()
    },

    progress: async value => {
      await job.updateProgress(jobRecordHelper.progressOf(value))
    },

    children: async <T>() => jobRecordHelper.byJobId(await job.getChildrenValues<T>()),

    failedChildren: async () => jobRecordHelper.byJobId(await job.getIgnoredChildrenFailures()),
  })

  const dispatch = async (
    queue: string, job: Job<unknown, unknown>, token: string | undefined, signal: AbortSignal,
    lockDuration: number, entrypoints: Set<string>
  ): Promise<unknown> => {
    const registered = processors.get(queue)?.get(job.name)
    const processor: JobProcessor<any, unknown> | undefined = registered
      ?? (entrypoints.has(job.name) ? entrypointJobsOf(context()).processor() : undefined)

    if (processor == null) {
      // Marshalled inside an UnrecoverableError so that both readers get what they need: bullmq
      // sees a class that means "do not retry", the producer's `wait` rebuilds `UnknownJobName`.
      throw new UnrecoverableError(
        ResilientError.marshal(new UnknownJobName(`${queue}:${job.name}`)).message
      )
    }

    const handled = jobContext(queue, job, token, signal, lockDuration)
    const run = async (): Promise<unknown> => await processor(handled)
    log.debug('Job started', {
      queue, name: job.name, id: job.id, attempt: job.attemptsStarted, stalls: handled.stalls,
    }, { event: 'job.start' })

    try {
      const result = hooks.wrapHandler != null ? await hooks.wrapHandler(handled, run) : await run()
      // An entrypoint job answers a refusal in its reply, so the producer rebuilds it as its own class.
      // Returned as it is, bullmq would record a refused job as COMPLETED; failed unrecoverably, it is
      // a visible failure that is not retried, and `wait` rebuilds the same class from the reason.
      const refusal = registered == null ? jobRecordHelper.refusalOf(result) : null
      if (refusal != null) {
        throw new UnrecoverableError(refusal)
      }

      return result
    } catch (e) {
      // A domain refusal has to cross the hop as the class it was thrown as. Marshalling it into
      // the failure reason is what lets `wait` rebuild it instead of handing back a string.
      if (e instanceof ResilientError) {
        throw new Error(ResilientError.marshal(e).message)
      }

      throw e
    }
  }

  /** Whether this failure is the job's last — retries spent, or a refusal to retry at all. */
  const settled = (job: Job<unknown, unknown>, error: Error): boolean =>
    error instanceof UnrecoverableError
    || error.message === STALLED_FAILURE
    || job.attemptsMade >= (job.opts.attempts ?? DEFAULT_ATTEMPTS)

  const observe = (queue: string, worker: Worker<unknown, unknown>): void => {
    // Connection trouble repeats on every reconnect attempt: one line per window is enough.
    worker.on('error', error => {
      if (logThrottle(`${location}:${queue}:error`)) {
        log.error('Queue worker error', { worker: alias, queue, error })
      }
    })

    worker.on('completed', (job, result) => {
      log.debug('Job finished', { queue, name: job.name, id: job.id }, { event: 'job.stop' })
      report(hooks.onJobResult?.({
        type: JobEventType.Completed, id: job.id ?? '', queue, name: job.name, result
      }))
    })

    worker.on('failed', (job, error) => {
      // bullmq reports a stalled job whose record it already dropped without the job itself.
      if (job == null) {
        return
      }
      log.warn('Job attempt failed', {
        queue, name: job.name, id: job.id, attempt: job.attemptsMade, error,
      }, { event: 'job.fail' })
      report(hooks.onJobResult?.({
        type: JobEventType.Failed, id: job.id ?? '', queue, name: job.name, error: error.message
      }))
      if (error.message === STALLED_FAILURE) {
        report(hooks.onJobStalled?.({ id: job.id ?? '', queue, name: job.name }, 'failed'))
      }
      if (settled(job, error)) {
        log.warn('Job dead', {
          queue, name: job.name, id: job.id, attempts: job.attemptsMade, reason: error.message,
        }, { event: 'job.dead' })
        report(hooks.onJobDead?.(jobRecordHelper.jobRecordOf(queue, job, JobState.Failed), error.message))
      }
    })

    worker.on('stalled', jobId => {
      log.warn('Job stalled', { queue, id: jobId }, { event: 'job.stalled' })
      // The stalled report carries an id alone, and the hook describes a job — so the name comes
      // from the queue, and a job already gone is reported nameless rather than not at all.
      void queues.get(queue)?.getJob(jobId).then(
        job => report(hooks.onJobStalled?.(
          { id: jobId, queue, name: job?.name ?? '' }, 'stalled'
        ))
      ).catch(error => log.error('Job stalled report failed', { worker: alias, queue, error }))
    })
  }

  const optionsOf = (
    queue: string, connection: WorkerOptions['connection'], prefix: string, lockDuration: number
  ): WorkerOptions => {
    const declared = queueConfigOf(context().cfg).queueOf(queue).worker ?? {}
    const options: WorkerOptions = {
      connection,
      prefix,
      lockDuration,
      stalledInterval: declared.stalledInterval ?? DEFAULT_STALLED_INTERVAL,
      maxStalledCount: declared.maxStalledCount ?? DEFAULT_MAX_STALLED_COUNT,
      // Bound explicitly by `start()`: a worker that began consuming inside its constructor would
      // take jobs while the application is still registering the processors that run them.
      autorun: false,
    }
    // Written only when declared — bullmq's own default is applied by merging over the options
    // object, so an explicit `undefined` would erase it rather than leave it alone.
    if (declared.concurrency != null) {
      options.concurrency = declared.concurrency
    }

    return options
  }

  const service: RedisQueueWorkerService = createService<RedisQueueWorkerService>(alias, {
    hooks: next => {
      hooks = { ...hooks, ...next }
    },

    /**
     * @throws {QueueNotListening} when this process does not consume that queue — which queues it
     * consumes is configuration, so this is a deployment question rather than a code one.
     */
    process: (queue, name, processor) => {
      if (!queueConfigOf(context().cfg).isListening(queue)) {
        throw new QueueNotListening(`${queue}:${name}`)
      }
      const registered = processors.get(queue) ?? new Map<string, JobProcessor<any, unknown>>()
      registered.set(name, processor)
      processors.set(queue, registered)
    },

    /**
     * Bind every queue this process consumes. Idempotent: a queue already bound is left as it is,
     * so a second start after a late declaration adds only what is new.
     */
    start: async () => {
      const ctx = context()
      const listen = ctx.cfg.queue?.listen ?? []
      if (listen.length === 0) {
        return
      }

      const { client, blocking, prefix } = await queueConnectionHelper.queueConnection(
        ctx.service<RedisDbService>(serviceAlias), dbAlias
      )

      // Which entrypoints this process both SERVES and LISTENS to. Read once, here, because an
      // entrypoint bound after the worker starts was not part of what this process promised.
      const served = entrypointJobsOf(ctx).served()
      const bound: string[] = []

      for (const name of listen) {
        if (workers.has(name)) {
          continue
        }
        const entrypoints = new Set<string>(
          (served.get(name) ?? []).map((entrypoint: CommonEntrypoint) => entrypoint.alias)
        )
        const lockDuration = queueConfigOf(ctx.cfg).queueOf(name).worker?.lockDuration ?? DEFAULT_LOCK_DURATION
        const controller = new AbortController()

        const worker = new Worker<unknown, unknown>(
          name,
          async (job, token) => await dispatch(
            name, job, token, controller.signal, lockDuration, entrypoints
          ),
          optionsOf(name, { ...blocking } as unknown as ConnectionOptions, prefix, lockDuration)
        )
        observe(name, worker)

        const queue = new Queue(name, { connection: client, prefix })
        const globalConcurrency = queueConfigOf(ctx.cfg).queueOf(name).globalConcurrency
        if (globalConcurrency != null) {
          if (!Number.isSafeInteger(globalConcurrency) || globalConcurrency < 1) {
            await Promise.all([worker.close(), queue.close()])
            throw new Error(`Invalid global concurrency for ${name}`)
          }
          try {
            await queue.setGlobalConcurrency(globalConcurrency)
          } catch (error) {
            await Promise.all([worker.close(), queue.close()])
            throw error
          }
        }
        queues.set(name, queue)
        aborts.set(name, controller)
        workers.set(name, worker)

        void worker.run().catch(
          error => log.error('Queue worker stopped consuming', { worker: alias, queue: name, error })
        )
        bound.push(name)
        log.info('Queue worker started', { worker: alias, queue: name }, { event: 'queue.worker.start' })
      }

      // Schedules are reconciled only once every worker is already consuming, and only for the
      // queues this process consumes — a producer creates none. `syncSchedules` catches and logs
      // every step itself, so neither a refused declaration nor a broker failure can stop a worker.
      await Promise.all(bound.map(async name => {
        const bullQueue = queues.get(name)
        if (bullQueue != null) {
          await queueScheduleHelper.syncSchedules(bullQueue, ctx.cfg, name).catch(
            error => log.error('Queue schedules not reconciled', { worker: alias, queue: name, error })
          )
        }
      }))

      if (terminate == null) {
        // A rollout is the ordinary way a worker ends, and an unclosed worker leaves its jobs to
        // be reclaimed as stalled. Stopping is all this does — exiting is the application's call.
        terminate = () => void service.stop()
        process.on('SIGTERM', terminate)
      }
    },

    /** Drains: `close` lets the jobs in flight finish before the connections go. */
    stop: async () => {
      for (const [name, worker] of workers) {
        await worker.close()
        log.info('Queue worker stopped', { worker: alias, queue: name }, { event: 'queue.worker.stop' })
      }
      aborts.forEach(controller => controller.abort())
      for (const bullQueue of queues.values()) {
        await bullQueue.close()
      }
      workers.clear()
      queues.clear()
      aborts.clear()
      if (terminate != null) {
        process.off('SIGTERM', terminate)
        terminate = undefined
      }
    },

    listening: () => [...workers.keys()],
  })

  return service
}

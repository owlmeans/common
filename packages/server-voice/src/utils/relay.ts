import {
  VOICE_LIVE_BYTES_PER_SECOND, VOICE_LIVE_FORMAT, VoiceError, VoiceLiveMessage, VoiceProviderError, VoiceUnavailableError,
  VoiceUnsupportedTypeError,
} from '@owlmeans/common-voice'
import type {
  VoiceLiveDelta, VoiceLiveDone, VoiceLiveFailure, VoiceLiveReady, VoiceTranscribeQuery, VoiceUsage,
} from '@owlmeans/common-voice'
import type { BasicConfig, BasicContext } from '@owlmeans/context'
import { logger } from '@owlmeans/log'
import type { VoiceLiveSession, VoiceOutcome } from '../types.js'
import { voiceLiveFailureUtils } from './failure.js'
import { voiceLiveFrameUtils } from './frames.js'
import { VOICE_LIVE_BUSY, VOICE_LIVE_MALFORMED_START } from './relay/consts.js'
import type { VoiceLiveRelay, VoiceLiveRelayDeps, VoiceLiveRun } from './relay/types.js'

const log = logger('voice:live')

/**
 * The live sessions of one socket. `start` runs `enabled`, `live`, `admit` (a refusal is an `error`
 * frame, the socket stays open) and `options`, then opens the provider and answers `ready`; `audio`
 * is metered (`bytes / VOICE_LIVE_BYTES_PER_SECOND`) and forwarded up to `maxSeconds`, where the
 * session finishes by itself, as it does after `idleMs` without audio; `stop` finishes, settles on
 * the provider's seconds (else the metered ones, rounded up) and answers `done`; `cancel` and a closed
 * socket drop the session and settle any audio the provider received (at least a second, rounded up). A
 * provider failure is an `error` 502 and is never settled. Audio and text never reach a log.
 */
export const makeVoiceLiveRelay = <A, C extends BasicContext<BasicConfig>>(deps: VoiceLiveRelayDeps<A, C>): VoiceLiveRelay => {
  const { hooks, context, request, maxSeconds, idleMs } = deps
  // An even byte count — the ceiling never splits a sample.
  const capBytes = Math.floor(maxSeconds * VOICE_LIVE_BYTES_PER_SECOND / 2) * 2
  let queue: Promise<void> = Promise.resolve()
  let closed = false
  let current: VoiceLiveRun<A> | null = null
  let opening: AbortController | null = null

  const enqueue = (task: () => Promise<void>): void => {
    queue = queue.then(task).catch(error => { log.error('Voice live frame not handled', { error }) })
  }

  const send = async (event: VoiceLiveMessage, payload: VoiceLiveReady | VoiceLiveDelta | VoiceLiveDone | VoiceLiveFailure): Promise<void> => {
    if (closed) {
      return
    }
    try {
      await deps.send(event, payload)
    } catch (error) {
      log.debug('Voice live frame not sent', { event, error })
    }
  }

  const fail = async (error: unknown): Promise<void> => {
    const failure = voiceLiveFailureUtils.of(error)
    if (voiceLiveFailureUtils.isFault(error)) {
      log.error('Voice live session failed', { status: failure.status, error })
    } else {
      log.debug('Voice live session refused', { status: failure.status, code: failure.code })
    }
    await send(VoiceLiveMessage.Error, failure)
  }

  const end = (run: VoiceLiveRun<A>): void => {
    run.ended = true
    if (run.idle != null) {
      clearTimeout(run.idle)
      run.idle = null
    }
    if (current === run) {
      current = null
    }
  }

  const settle = async (run: VoiceLiveRun<A>, outcome: VoiceOutcome): Promise<boolean> => {
    try {
      await hooks.settle?.(request, run.admission, outcome, context)

      return true
    } catch (error) {
      await fail(error)

      return false
    }
  }

  /** The provider's reported duration when it has one, else the metered seconds rounded up; 0 without audio. */
  const billedOf = (usage: VoiceUsage, bytes: number): number => {
    const reported = usage.seconds
    if (typeof reported === 'number' && Number.isFinite(reported) && reported > 0) {
      return reported
    }

    return bytes > 0 ? Math.max(1, Math.ceil(bytes / VOICE_LIVE_BYTES_PER_SECOND)) : 0
  }

  /** The provider broke the session: 502 at once, nothing settled. */
  const broken = async (run: VoiceLiveRun<A>, error: unknown, stage: string): Promise<void> => {
    end(run)
    try {
      run.session.cancel()
    } catch {
      // The session is dropped either way.
    }
    log.warn('Voice live provider failed', { provider: run.provider, stage, bytes: run.bytes, error })
    await fail(error instanceof VoiceError ? error : new VoiceProviderError(run.provider))
  }

  const finish = async (run: VoiceLiveRun<A>, reason: string): Promise<void> => {
    if (run.ended) {
      return
    }
    end(run)
    let result
    try {
      result = await run.session.finish()
    } catch (error) {
      log.warn('Voice live provider failed', { provider: run.provider, stage: 'finish', reason, bytes: run.bytes, error })
      await fail(error instanceof VoiceError ? error : new VoiceProviderError(run.provider))
      return
    }
    const text = result.text.trim()
    const seconds = billedOf(result.usage, run.bytes)
    if (seconds > 0) {
      const outcome: VoiceOutcome = {
        provider: run.provider, model: result.model, seconds, usage: result.usage, bytes: run.bytes,
        type: VOICE_LIVE_FORMAT.type, empty: text === '',
      }
      if (!await settle(run, outcome)) {
        return
      }
    }
    log.debug('Voice live transcribed', {
      provider: run.provider, model: result.model, seconds, bytes: run.bytes, reason, empty: text === '', textLength: text.length,
    })
    await send(VoiceLiveMessage.Done, { text, seconds })
  }

  /**
   * Drop the session; whatever audio the provider received is settled — at least a second, rounded
   * up — because it transcribed it (its words may already have reached the client as deltas).
   */
  const abandon = async (run: VoiceLiveRun<A>, reason: string): Promise<void> => {
    if (run.ended) {
      return
    }
    end(run)
    try {
      run.session.cancel()
    } catch {
      // The session is dropped either way.
    }
    const seconds = billedOf({}, run.bytes)
    if (seconds > 0) {
      await settle(run, {
        provider: run.provider, model: run.model, seconds, usage: {},
        bytes: run.bytes, type: VOICE_LIVE_FORMAT.type, empty: true,
      })
    }
    log.debug('Voice live cancelled', { provider: run.provider, reason, bytes: run.bytes })
  }

  const arm = (run: VoiceLiveRun<A>): void => {
    if (run.idle != null) {
      clearTimeout(run.idle)
    }
    run.idle = setTimeout(() => {
      run.idle = null
      enqueue(async () => { await finish(run, 'idle') })
    }, idleMs)
  }

  const allowed = async (): Promise<boolean> => {
    const host = deps.host()

    return host?.liveAvailable() === true
      && (hooks.enabled == null || await hooks.enabled(request, context))
      && (hooks.live == null || await hooks.live(request, context))
  }

  const open = async (hints: VoiceTranscribeQuery, abort: AbortController): Promise<void> => {
    if (!await allowed()) {
      throw new VoiceUnavailableError('disabled')
    }
    const admission = hooks.admit != null ? await hooks.admit(request, hints, context) : undefined as A
    const asked = hooks.options != null ? await hooks.options(request, hints, admission, context) : {}
    const host = deps.host()
    const provider = asked.provider != null ? host?.getLive(asked.provider) ?? null : host?.activeLive() ?? null
    if (provider == null || provider.ready?.() === false) {
      throw new VoiceUnavailableError(asked.provider ?? 'no-provider')
    }
    if (closed) {
      return
    }
    const language = asked.language ?? hints.language
    let session: VoiceLiveSession
    try {
      session = await provider.open({
        ...(asked.model != null ? { model: asked.model } : {}),
        ...(language != null ? { language } : {}),
        ...(asked.keywords != null ? { keywords: asked.keywords } : {}),
        signal: abort.signal,
      })
    } catch (error) {
      if (closed || abort.signal.aborted) {
        return
      }
      log.warn('Voice live provider failed', { provider: provider.id, stage: 'open', error })
      throw error instanceof VoiceError ? error : new VoiceProviderError(provider.id)
    }
    if (closed || abort.signal.aborted) {
      session.cancel()
      return
    }

    const run: VoiceLiveRun<A> = {
      session, provider: provider.id, model: asked.model ?? session.model ?? provider.id, admission, bytes: 0, idle: null,
      ended: false,
    }
    current = run
    session.onDelta(text => {
      if (!run.ended && text !== '') {
        void send(VoiceLiveMessage.Delta, { text })
      }
    })
    session.onFailure?.(error => {
      enqueue(async () => {
        if (!run.ended) {
          await broken(run, error, 'stream')
        }
      })
    })
    arm(run)
    log.debug('Voice live opened', { provider: provider.id, model: run.model, maxSeconds })
    await send(VoiceLiveMessage.Ready, { maxSeconds })
  }

  const start: VoiceLiveRelay['start'] = payload => {
    enqueue(async () => {
      if (closed) {
        return
      }
      if (current != null) {
        await send(VoiceLiveMessage.Error, { ...VOICE_LIVE_BUSY })
        return
      }
      const hints = voiceLiveFrameUtils.start(payload)
      if (hints == null) {
        await send(VoiceLiveMessage.Error, { ...VOICE_LIVE_MALFORMED_START })
        return
      }
      const abort = new AbortController()
      opening = abort
      try {
        await open(hints, abort)
      } catch (error) {
        await fail(error)
      } finally {
        if (opening === abort) {
          opening = null
        }
      }
    })
  }

  const audio: VoiceLiveRelay['audio'] = payload => {
    enqueue(async () => {
      const run = current
      if (run == null || run.ended) {
        return
      }
      const bytes = voiceLiveFrameUtils.audio(payload)
      if (bytes == null) {
        await abandon(run, 'malformed')
        await fail(new VoiceUnsupportedTypeError('pcm'))
        return
      }
      const take = Math.min(bytes.byteLength, capBytes - run.bytes)
      if (take > 0) {
        try {
          run.session.append(take === bytes.byteLength ? bytes : bytes.subarray(0, take))
        } catch (error) {
          await broken(run, error, 'append')
          return
        }
        run.bytes += take
      }
      if (run.ended) {
        return
      }
      if (run.bytes >= capBytes) {
        await finish(run, 'limit')
        return
      }
      arm(run)
    })
  }

  const stop: VoiceLiveRelay['stop'] = () => {
    enqueue(async () => {
      const run = current
      if (run != null) {
        await finish(run, 'stop')
      }
    })
  }

  const cancel: VoiceLiveRelay['cancel'] = () => {
    enqueue(async () => {
      const run = current
      if (run != null) {
        await abandon(run, 'cancel')
      }
    })
  }

  const close: VoiceLiveRelay['close'] = () => {
    closed = true
    opening?.abort()
    enqueue(async () => {
      const run = current
      if (run != null) {
        await abandon(run, 'close')
      }
    })
  }

  return { start, audio, stop, cancel, close }
}

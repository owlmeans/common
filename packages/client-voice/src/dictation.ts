import { VOICE_LIMITS, VoiceEmptyError, VoiceUnsupportedTypeError } from '@owlmeans/common-voice'
import type { VoiceTranscribeCallOptions } from './client/types.js'
import { VOICE_DICTATION_TICK_MS, VoiceDictationState, VoiceFailureKind } from './consts.js'
import type { VoiceTranscript } from '@owlmeans/common-voice'
import type { VoiceDictation, VoiceDictationOptions, VoiceDictationSnapshot } from './dictation/types.js'
import { voiceFailureHelper } from './failure.js'
import type { VoiceLiveRun } from './dictation/types.local.js'
import type { VoiceFailure } from './types.js'

/**
 * The dictation state machine for one control. Platform-agnostic: timers only, no DOM. File mode
 * records with the recorder and sends the recording; live mode streams with the streamer over a live
 * channel and carries `interim` while it runs.
 */
export const createVoiceDictation = (initial: VoiceDictationOptions): VoiceDictation => {
  let options = initial
  let snapshot: VoiceDictationSnapshot = { state: VoiceDictationState.Idle, elapsedMs: 0, level: 0, failure: null }
  const listeners = new Set<() => void>()
  let ticker: ReturnType<typeof setInterval> | null = null
  let upload: AbortController | null = null
  // The live run in progress; `null` while a file dictation runs or nothing does.
  let live: VoiceLiveRun | null = null
  // Every start and cancel opens a new run; a late answer of an older run is dropped.
  let run = 0

  const set = (patch: Partial<VoiceDictationSnapshot>): void => {
    snapshot = { ...snapshot, ...patch }
    for (const listener of [...listeners]) listener()
  }

  const idle = (failure: VoiceFailure | null = snapshot.failure): void => {
    live = null
    snapshot = { state: VoiceDictationState.Idle, elapsedMs: 0, level: 0, failure }
    set({})
  }

  const halt = (): void => {
    if (ticker != null) clearInterval(ticker)
    ticker = null
  }

  const maxMs = (): number => live?.maxMs ?? (options.maxSeconds ?? VOICE_LIMITS.maxSeconds) * 1000

  /** The dictation ended with a transcript: its text, or `Empty` when nothing was recognized. */
  const deliver = (current: number, transcript: VoiceTranscript): void => {
    const text = transcript.text.trim()
    if (text === '') {
      report(current, { kind: VoiceFailureKind.Empty, error: new VoiceEmptyError('transcript') })
      return
    }
    idle(null)
    options.onText(text, transcript)
  }

  /** A live session the service ended while the person still spoke (its ceiling, silence, a failure). */
  const ended = (current: number, active: VoiceLiveRun, outcome: { transcript: VoiceTranscript } | { error: unknown }): void => {
    const state = snapshot.state
    if (current !== run || live !== active || active.channel == null) return
    if (state !== VoiceDictationState.Arming && state !== VoiceDictationState.Recording) return
    const streamer = active.streamer
    // A new run: the start still in progress sees it and releases what it opened.
    const settled = ++run
    halt()
    streamer?.cancel()
    if ('transcript' in outcome) {
      deliver(settled, outcome.transcript)
    } else {
      report(settled, voiceFailureHelper.of(outcome.error))
    }
  }

  const stopLive = async (current: number, active: VoiceLiveRun): Promise<void> => {
    try {
      await active.streamer.stop()
      if (current !== run || active.channel == null) return
      const transcript = await active.channel.stop()
      if (current !== run) return
      deliver(current, transcript)
    } catch (error) {
      report(current, voiceFailureHelper.of(error))
    }
  }

  const startLive = async (current: number, active: VoiceLiveRun): Promise<void> => {
    const client = options.liveClient!
    const channel = await client.open({
      ...(options.scope != null ? { scope: options.scope } : {}),
      ...(options.language != null ? { language: options.language } : {}),
      onDelta: text => {
        if (current !== run) return
        set({ interim: `${snapshot.interim ?? ''}${text}` })
      },
    })
    if (current !== run) {
      channel.cancel()
      return
    }
    active.channel = channel
    active.maxMs = Math.min(active.maxMs, channel.maxSeconds * 1000)
    channel.result.then(
      transcript => { ended(current, active, { transcript }) },
      error => { ended(current, active, { error }) },
    )
    try {
      await active.streamer.start(pcm => { channel.send(pcm) })
    } catch (error) {
      // Dropped by the dictation itself: its own cancellation is not an ending to report.
      active.channel = null
      channel.cancel()
      throw error
    }
    if (current !== run) {
      // Cancelled (or ended by the service) while the microphone was being asked for.
      active.streamer.cancel()
      channel.cancel()
      return
    }
    active.startedAt = Date.now()
    set({ state: VoiceDictationState.Recording })
    ticker = setInterval(tick, options.tickMs ?? VOICE_DICTATION_TICK_MS)
  }

  const report = (current: number, failure: VoiceFailure): void => {
    if (current !== run) return
    halt()
    idle(failure)
    options.onError?.(failure)
  }

  const stop: VoiceDictation['stop'] = async () => {
    if (snapshot.state !== VoiceDictationState.Recording) return
    const current = run
    halt()
    set({ state: VoiceDictationState.Transcribing, level: 0 })
    if (live != null) {
      await stopLive(current, live)
      return
    }
    try {
      const recording = await options.recorder.stop()
      if (current !== run) return
      if (recording.bytes < VOICE_LIMITS.minBytes) {
        report(current, { kind: VoiceFailureKind.Empty, error: new VoiceEmptyError('recording') })
        return
      }
      upload = new AbortController()
      const call: VoiceTranscribeCallOptions = {
        ...(options.scope != null ? { scope: options.scope } : {}),
        ...(options.language != null ? { language: options.language } : {}),
        signal: upload.signal,
      }
      const transcript = await (options.transcribe ?? options.client.transcribe)(recording, call)
      if (current !== run) return
      upload = null
      deliver(current, transcript)
    } catch (error) {
      if (current === run) upload = null
      report(current, voiceFailureHelper.of(error))
    }
  }

  const tick = (): void => {
    const source = live?.streamer ?? options.recorder
    const elapsedMs = live != null ? live.streamer.elapsedMs?.() ?? Date.now() - live.startedAt : options.recorder.elapsedMs()
    set({ elapsedMs, level: Math.max(0, Math.min(1, source.level())) })
    if (elapsedMs >= maxMs()) {
      void stop()
    }
  }

  const start: VoiceDictation['start'] = async () => {
    if (snapshot.state !== VoiceDictationState.Idle) return
    const current = ++run
    set({ state: VoiceDictationState.Arming, elapsedMs: 0, level: 0, failure: null })
    try {
      if (options.admit != null && !await options.admit()) {
        if (current === run) idle(null)
        return
      }
      if (current !== run) return
      const streamer = options.streamer
      if (options.mode === 'live' && options.liveClient != null && streamer != null && streamer.supported?.() !== false) {
        live = { streamer, channel: null, startedAt: Date.now(), maxMs: (options.maxSeconds ?? VOICE_LIMITS.maxSeconds) * 1000 }
        set({ interim: '' })
        await startLive(current, live)
        return
      }
      if (!options.recorder.supported()) {
        report(current, { kind: VoiceFailureKind.Unsupported, error: new VoiceUnsupportedTypeError('recorder') })
        return
      }
      await options.recorder.start({ maxSeconds: options.maxSeconds ?? VOICE_LIMITS.maxSeconds })
      if (current !== run) {
        // Cancelled while the microphone was being asked for.
        options.recorder.cancel()
        return
      }
      set({ state: VoiceDictationState.Recording })
      ticker = setInterval(tick, options.tickMs ?? VOICE_DICTATION_TICK_MS)
    } catch (error) {
      report(current, voiceFailureHelper.of(error))
    }
  }

  const cancel: VoiceDictation['cancel'] = () => {
    const state = snapshot.state
    if (state === VoiceDictationState.Idle) return
    run++
    halt()
    if (live != null) {
      live.streamer.cancel()
      live.channel?.cancel()
    } else if (state === VoiceDictationState.Recording || state === VoiceDictationState.Arming) {
      options.recorder.cancel()
    }
    upload?.abort()
    upload = null
    idle()
  }

  const toggle: VoiceDictation['toggle'] = async () => {
    switch (snapshot.state) {
      case VoiceDictationState.Idle: return await start()
      case VoiceDictationState.Recording: return await stop()
      case VoiceDictationState.Arming: return cancel()
      default: return
    }
  }

  const state: VoiceDictation['state'] = () => snapshot

  const subscribe: VoiceDictation['subscribe'] = listener => {
    listeners.add(listener)

    return () => { listeners.delete(listener) }
  }

  const configure: VoiceDictation['configure'] = next => { options = next }

  const dispose: VoiceDictation['dispose'] = () => {
    cancel()
    listeners.clear()
  }

  return { start, stop, toggle, cancel, state, subscribe, configure, dispose }
}

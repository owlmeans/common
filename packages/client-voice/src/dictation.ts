import { VOICE_LIMITS, VoiceEmptyError, VoiceUnsupportedTypeError } from '@owlmeans/common-voice'
import type { VoiceTranscribeCallOptions } from './client/types.js'
import { VOICE_DICTATION_TICK_MS, VoiceDictationState, VoiceFailureKind } from './consts.js'
import type { VoiceDictation, VoiceDictationOptions, VoiceDictationSnapshot } from './dictation/types.js'
import { voiceFailureHelper } from './failure.js'
import type { VoiceFailure } from './types.js'

/** The dictation state machine for one control. Platform-agnostic: timers only, no DOM. */
export const createVoiceDictation = (initial: VoiceDictationOptions): VoiceDictation => {
  let options = initial
  let snapshot: VoiceDictationSnapshot = { state: VoiceDictationState.Idle, elapsedMs: 0, level: 0, failure: null }
  const listeners = new Set<() => void>()
  let ticker: ReturnType<typeof setInterval> | null = null
  let upload: AbortController | null = null
  // Every start and cancel opens a new run; a late answer of an older run is dropped.
  let run = 0

  const set = (patch: Partial<VoiceDictationSnapshot>): void => {
    snapshot = { ...snapshot, ...patch }
    for (const listener of [...listeners]) listener()
  }

  const idle = (failure: VoiceFailure | null = snapshot.failure): void =>
    set({ state: VoiceDictationState.Idle, elapsedMs: 0, level: 0, failure })

  const halt = (): void => {
    if (ticker != null) clearInterval(ticker)
    ticker = null
  }

  const maxMs = (): number => (options.maxSeconds ?? VOICE_LIMITS.maxSeconds) * 1000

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
      const text = transcript.text.trim()
      if (text === '') {
        report(current, { kind: VoiceFailureKind.Empty, error: new VoiceEmptyError('transcript') })
        return
      }
      idle(null)
      options.onText(text, transcript)
    } catch (error) {
      if (current === run) upload = null
      report(current, voiceFailureHelper.of(error))
    }
  }

  const tick = (): void => {
    const elapsedMs = options.recorder.elapsedMs()
    set({ elapsedMs, level: Math.max(0, Math.min(1, options.recorder.level())) })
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
    if (state === VoiceDictationState.Recording || state === VoiceDictationState.Arming) {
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

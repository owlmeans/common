import { describe, expect, test } from 'bun:test'
import type { VoiceTranscript } from '@owlmeans/common-voice'
import { createVoiceDictation, VoiceDictationState, VoiceFailureKind } from '../src/index.js'
import type { VoiceDictationOptions, VoiceFailure } from '../src/index.js'
import { makeScriptedClient, makeScriptedRecorder, recordingOf, tooLong } from './context.js'

const transcript = (text: string): () => Promise<VoiceTranscript> => async () => ({ text, seconds: 2, language: 'en' })

const until = async (check: () => boolean, ms: number = 2000): Promise<void> => {
  const deadline = Date.now() + ms
  while (!check()) {
    if (Date.now() > deadline) throw new Error('condition not reached')
    await new Promise(resolve => setTimeout(resolve, 5))
  }
}

const setup = (overrides: Partial<VoiceDictationOptions> = {}, answer = transcript(' Hello world ')) => {
  const recorder = makeScriptedRecorder()
  const client = makeScriptedClient(answer)
  const texts: string[] = []
  const failures: VoiceFailure[] = []
  const states: VoiceDictationState[] = []
  const dictation = createVoiceDictation({
    client, recorder, tickMs: 5, scope: 'p1',
    onText: text => { texts.push(text) }, onError: failure => { failures.push(failure) },
    ...overrides,
  })
  dictation.subscribe(() => {
    const state = dictation.state().state
    if (states.at(-1) !== state) states.push(state)
  })

  return { recorder, client, texts, failures, states, dictation }
}

describe('@owlmeans/client-voice — dictation', () => {
  test('idle → arming → recording → transcribing → idle hands over the trimmed text', async () => {
    const { dictation, texts, states, client } = setup()
    await dictation.start()
    expect(dictation.state().state).toBe(VoiceDictationState.Recording)
    await dictation.stop()

    expect(states).toEqual([
      VoiceDictationState.Arming, VoiceDictationState.Recording, VoiceDictationState.Transcribing, VoiceDictationState.Idle,
    ])
    expect(texts).toEqual(['Hello world'])
    expect(client.sent).toHaveLength(1)
    expect(dictation.state()).toEqual({ state: VoiceDictationState.Idle, elapsedMs: 0, level: 0, failure: null })
  })

  test('the recording stops by itself at maxSeconds; elapsed time and level are read while it runs', async () => {
    const { dictation, recorder, texts } = setup({ maxSeconds: 1 })
    await dictation.start()
    recorder.elapsed = 400
    await until(() => dictation.state().elapsedMs === 400)
    expect(dictation.state().level).toBe(0.5)

    recorder.elapsed = 1000
    await until(() => texts.length === 1)
    expect(recorder.calls).toEqual(['start', 'stop'])
  })

  test('an empty transcript, a too-short recording and a refused microphone report a failure, never text', async () => {
    const empty = setup({}, transcript('   '))
    await empty.dictation.start()
    await empty.dictation.stop()
    expect(empty.texts).toEqual([])
    expect(empty.failures.map(failure => failure.kind)).toEqual([VoiceFailureKind.Empty])
    expect(empty.dictation.state().failure?.kind).toBe(VoiceFailureKind.Empty)

    const short = setup()
    short.recorder.next = recordingOf(100, 0.1)
    await short.dictation.start()
    await short.dictation.stop()
    expect(short.client.sent).toHaveLength(0)
    expect(short.failures.map(failure => failure.kind)).toEqual([VoiceFailureKind.Empty])

    const denied = setup()
    denied.recorder.refuse = Object.assign(new Error('Permission denied'), { name: 'NotAllowedError' })
    await denied.dictation.start()
    expect(denied.dictation.state().state).toBe(VoiceDictationState.Idle)
    expect(denied.failures.map(failure => failure.kind)).toEqual([VoiceFailureKind.Denied])
  })

  test('a server refusal is classified; admit false ends the start quietly; an unsupported platform says so', async () => {
    const long = setup({}, tooLong)
    await long.dictation.start()
    await long.dictation.stop()
    expect(long.failures.map(failure => [failure.kind, failure.status])).toEqual([[VoiceFailureKind.TooLong, 413]])

    const refused = setup({ admit: async () => false })
    await refused.dictation.start()
    expect(refused.recorder.calls).toEqual([])
    expect(refused.failures).toEqual([])
    expect(refused.dictation.state().state).toBe(VoiceDictationState.Idle)

    const recorder = makeScriptedRecorder(false)
    const failures: VoiceFailure[] = []
    const unsupported = createVoiceDictation({
      client: makeScriptedClient(transcript('x')), recorder, onText: () => {}, onError: failure => { failures.push(failure) },
    })
    await unsupported.start()
    expect(failures.map(failure => failure.kind)).toEqual([VoiceFailureKind.Unsupported])
  })

  test('toggle starts and stops; cancel while arming releases the microphone and reports nothing', async () => {
    const { dictation, recorder, texts, failures } = setup()
    await dictation.toggle()
    expect(dictation.state().state).toBe(VoiceDictationState.Recording)
    await dictation.toggle()
    expect(texts).toEqual(['Hello world'])

    recorder.hold()
    const starting = dictation.start()
    expect(dictation.state().state).toBe(VoiceDictationState.Arming)
    dictation.cancel()
    recorder.release()
    await starting

    expect(dictation.state().state).toBe(VoiceDictationState.Idle)
    expect(recorder.calls.slice(-3)).toEqual(['start', 'cancel', 'cancel'])
    expect(failures).toEqual([])
  })

  test('an application transcribe replaces the client and receives the scope and an abort signal', async () => {
    const seen: Array<{ scope?: string, signal?: AbortSignal }> = []
    const { dictation, client, texts } = setup({
      transcribe: async (_recording, call) => { seen.push(call); return { text: 'from the app', seconds: 2 } },
    })
    await dictation.start()
    await dictation.stop()

    expect(client.sent).toHaveLength(0)
    expect(texts).toEqual(['from the app'])
    expect(seen[0].scope).toBe('p1')
    expect(seen[0].signal).toBeInstanceOf(AbortSignal)
  })
})

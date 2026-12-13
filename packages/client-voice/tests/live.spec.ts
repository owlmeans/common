import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { AuthenticationStage } from '@owlmeans/auth'
import { VoiceLiveError } from '@owlmeans/common-voice'
import type { ClientEntrypoint } from '@owlmeans/client-entrypoint'
import { socketClientHelper } from '@owlmeans/client-socket'
import { ResilientError } from '@owlmeans/error'
import type { Connection } from '@owlmeans/socket'
import {
  createVoiceDictation, VOICE_LIVE_CLOSED, VOICE_LIVE_TIMEOUT, voiceFailureHelper, VoiceDictationState, VoiceFailureKind,
} from '../src/index.js'
import type { VoiceDictationOptions, VoiceDictationSnapshot, VoiceFailure } from '../src/index.js'
import { makeScriptedClient, makeScriptedRecorder } from './context.js'
import { LIVE_TOKEN, makeScriptedLiveClient, makeScriptedStreamer, makeVoiceLiveHarness } from './live-context.js'
import type { VoiceLiveHarness } from './live-context.js'

/** An application refusal with its own 402 — what a balance gate throws from `admit`. */
class TestLiveRefusal extends ResilientError {
  public static override typeName = 'TestClientLiveRefusal'
  public static httpStatus = 402

  constructor(message: string = 'out-of-tokens:voice-budget') {
    super(TestLiveRefusal.typeName, message)
  }
}
ResilientError.registerErrorClass(TestLiveRefusal)

const SECOND = 48_000

const until = async (check: () => boolean, ms: number = 3000): Promise<void> => {
  const deadline = Date.now() + ms
  while (!check()) {
    if (Date.now() > deadline) throw new Error('condition not reached')
    await new Promise(resolve => setTimeout(resolve, 5))
  }
}

const failureOf = async (work: Promise<unknown>): Promise<unknown> => {
  try {
    await work
  } catch (error) {
    return error
  }
  throw new Error('expected a failure')
}

const authenticate = (token: string = LIVE_TOKEN) => async (connection: Connection): Promise<void> => {
  await connection.auth(AuthenticationStage.Authenticate, { token })
}

describe('@owlmeans/client-voice — makeVoiceLiveClient against a real live socket', () => {
  let harness: VoiceLiveHarness

  beforeAll(async () => { harness = await makeVoiceLiveHarness('calls') })
  afterAll(async () => { await harness.close() })

  test('open authenticates, starts and waits for ready; deltas flow; stop answers the done transcript', async () => {
    const deltas: string[] = []
    const channel = await harness.live({ authenticate: authenticate() }).open({
      scope: 'project-7', language: 'en', onDelta: text => { deltas.push(text) },
    })
    expect(channel.maxSeconds).toBe(3)

    channel.send(new Uint8Array(SECOND / 2))
    channel.send(new Uint8Array(SECOND / 2))
    await until(() => deltas.length === 2)
    const transcript = await channel.stop()

    expect(deltas).toEqual(['Live', ' words'])
    expect(transcript).toEqual({ text: 'Live words', seconds: 1 })
    expect(harness.provider.sessions.at(-1)).toMatchObject({ bytes: SECOND, options: { language: 'en' } })
    expect(harness.settled.at(-1)).toMatchObject({ seconds: 1, bytes: SECOND, type: 'audio/pcm' })
    expect(await channel.result).toEqual(transcript)
  })

  test('a refusal frame rejects open with its status, classified like the transcribe route\'s answer', async () => {
    harness.refuse.next = new TestLiveRefusal()
    const error = await failureOf(harness.live({ authenticate: authenticate() }).open({ onDelta: () => {} }))

    expect(error).toBeInstanceOf(VoiceLiveError)
    expect((error as Error).message).toBe('out-of-tokens:voice-budget')
    expect(voiceFailureHelper.of(error)).toMatchObject({ kind: VoiceFailureKind.Refused, status: 402 })
  })

  test('without the in-band authentication the service closes the socket and open rejects', async () => {
    const missing = await failureOf(harness.live().open({ onDelta: () => {} }))
    const wrong = await failureOf(harness.live({ authenticate: authenticate('nope') }).open({ onDelta: () => {} }))

    expect((missing as Error).message).toBe(VOICE_LIVE_CLOSED)
    expect((wrong as Error).message).toBe(VOICE_LIVE_CLOSED)
    expect(voiceFailureHelper.of(missing).kind).toBe(VoiceFailureKind.Failed)
  })

  test('cancel rejects the result and settles the quarter second already forwarded', async () => {
    const before = harness.settled.length
    const channel = await harness.live({ authenticate: authenticate() }).open({ onDelta: () => {} })
    channel.send(new Uint8Array(SECOND / 4))
    channel.cancel()

    expect(await failureOf(channel.result)).toBeInstanceOf(VoiceLiveError)
    await until(() => harness.provider.sessions.at(-1)?.cancelled === true)
    await until(() => harness.settled.length > before)
    expect(harness.settled.slice(before)).toEqual([expect.objectContaining({
      seconds: 1, bytes: SECOND / 4, type: 'audio/pcm', empty: true,
    })])
  })

  test('a session the service ends by itself at its ceiling settles the result without a stop', async () => {
    const channel = await harness.live({ authenticate: authenticate() }).open({ onDelta: () => {} })
    for (let sent = 0; sent < 4; sent++) channel.send(new Uint8Array(SECOND))

    expect(await channel.result).toEqual({ text: 'Live words', seconds: 3 })
  })

  test('an opening that does not answer in time rejects with a timeout', async () => {
    const error = await failureOf(harness.live({ connect: async () => await new Promise<Connection>(() => {}), readyTimeoutMs: 40 })
      .open({ onDelta: () => {} }))

    expect((error as Error).message).toBe(VOICE_LIVE_TIMEOUT)
  })

  test('the default socket stays outside the shared socket status: a session and a closed refusal report nothing', async () => {
    const status = harness.client.socketStatus()
    const heard: string[] = []
    const stop = status.subscribe(state => { heard.push(state) })

    const channel = await harness.live({ authenticate: authenticate() }).open({ onDelta: () => {} })
    channel.send(new Uint8Array(SECOND / 2))
    await channel.stop()
    // The service closes the socket of a refused authentication.
    await failureOf(harness.live({ authenticate: authenticate('nope') }).open({ onDelta: () => {} }))
    stop()

    expect(status.state()).toBe('online')
    expect(heard).toEqual([])
  })
})

describe('@owlmeans/client-voice — a live socket that never connects', () => {
  test('rejects as closed and leaves the shared socket status online, where a tracked socket reads lost', async () => {
    const harness = await makeVoiceLiveHarness('detached')
    await harness.close()
    const status = harness.client.socketStatus()

    const error = await failureOf(harness.live({ authenticate: authenticate() }).open({ onDelta: () => {} }))
    expect((error as Error).message).toBe(VOICE_LIVE_CLOSED)
    expect(status.state()).toBe('online')
    expect(status.retry()).toBe(false)

    // The same refused upgrade through client-socket's default (tracked) socket is the lost main connection.
    const entrypoint = harness.client.entrypoint<ClientEntrypoint<string>>(harness.tree.live as never)
    await failureOf(socketClientHelper.ws(entrypoint, undefined, { reconnect: false }))
    expect(status.state()).toBe('lost')
    // Never opened: a retry releases it, and its owner would dial again.
    expect(status.retry()).toBe(true)
    expect(status.state()).toBe('online')
  })
})

const setup = (overrides: Partial<VoiceDictationOptions> = {}, maxSeconds: number = 60) => {
  const recorder = makeScriptedRecorder()
  const streamer = makeScriptedStreamer()
  const liveClient = makeScriptedLiveClient(maxSeconds)
  const texts: string[] = []
  const failures: VoiceFailure[] = []
  const states: VoiceDictationState[] = []
  const interims: string[] = []
  const dictation = createVoiceDictation({
    client: makeScriptedClient(async () => ({ text: 'from a file', seconds: 1 })), recorder, streamer, liveClient,
    mode: 'live', tickMs: 5, scope: 'p1', language: 'pl',
    onText: text => { texts.push(text) }, onError: failure => { failures.push(failure) },
    ...overrides,
  })
  dictation.subscribe(() => {
    const snapshot = dictation.state()
    if (states.at(-1) !== snapshot.state) states.push(snapshot.state)
    if (snapshot.interim != null && interims.at(-1) !== snapshot.interim) interims.push(snapshot.interim)
  })
  const channel = () => liveClient.channels.at(-1)!

  return { recorder, streamer, liveClient, channel, texts, failures, states, interims, dictation }
}

describe('@owlmeans/client-voice — live dictation', () => {
  test('arming opens the channel and the stream; interim grows while recording; stop hands over the final text', async () => {
    const { dictation, streamer, channel, texts, states, interims, recorder } = setup()
    await dictation.start()
    expect(dictation.state()).toMatchObject({ state: VoiceDictationState.Recording, interim: '' })
    expect(channel().opened).toMatchObject({ scope: 'p1', language: 'pl' })

    streamer.push(new Uint8Array(4800))
    channel().opened!.onDelta('Spoken')
    channel().opened!.onDelta(' live')
    expect(dictation.state().interim).toBe('Spoken live')
    await dictation.stop()

    expect(states).toEqual([
      VoiceDictationState.Arming, VoiceDictationState.Recording, VoiceDictationState.Transcribing, VoiceDictationState.Idle,
    ])
    expect(interims).toEqual(['', 'Spoken', 'Spoken live'])
    expect(texts).toEqual(['Spoken live'])
    // The streamer's last partial frame reaches the channel before it stops.
    expect(channel().frames.map(frame => frame.byteLength)).toEqual([4800, 2])
    expect(streamer.calls).toEqual(['start', 'stop'])
    expect(channel().calls).toEqual(['stop'])
    expect(recorder.calls).toEqual([])
    expect(dictation.state()).toEqual({ state: VoiceDictationState.Idle, elapsedMs: 0, level: 0, failure: null })
  })

  test('without a supported streamer or a live client the dictation records a file', async () => {
    const unsupported = setup()
    unsupported.streamer.available = false
    await unsupported.dictation.start()
    await unsupported.dictation.stop()
    expect(unsupported.recorder.calls).toEqual(['start', 'stop'])
    expect(unsupported.liveClient.channels).toHaveLength(0)
    expect(unsupported.texts).toEqual(['from a file'])

    const clientless = setup({ liveClient: undefined })
    await clientless.dictation.start()
    expect(clientless.dictation.state().interim).toBeUndefined()
    await clientless.dictation.stop()
    expect(clientless.streamer.calls).toEqual([])
    expect(clientless.texts).toEqual(['from a file'])
  })

  test('the stream stops by itself at the shorter of maxSeconds and the service\'s ceiling', async () => {
    const { dictation, streamer, texts } = setup({ maxSeconds: 30 }, 1)
    await dictation.start()
    streamer.elapsed = 400
    await until(() => dictation.state().elapsedMs === 400)
    expect(dictation.state().level).toBe(0.25)

    streamer.elapsed = 1000
    await until(() => texts.length === 1)
    expect(streamer.calls).toEqual(['start', 'stop'])
  })

  test('a session the service ends while the person speaks ends the dictation: text or a classified failure', async () => {
    const done = setup()
    await done.dictation.start()
    done.channel().finish({ transcript: { text: ' Cut at the ceiling ', seconds: 60 } })
    await until(() => done.texts.length === 1)
    expect(done.texts).toEqual(['Cut at the ceiling'])
    expect(done.streamer.calls).toEqual(['start', 'cancel'])
    expect(done.dictation.state().state).toBe(VoiceDictationState.Idle)

    const failed = setup()
    await failed.dictation.start()
    failed.channel().finish({ error: VoiceLiveError.fromFailure({ status: 402, code: 'out-of-tokens:voice-budget' }) })
    await until(() => failed.failures.length === 1)
    expect(failed.failures.map(failure => [failure.kind, failure.status])).toEqual([[VoiceFailureKind.Refused, 402]])
    expect(failed.texts).toEqual([])

    const empty = setup()
    await empty.dictation.start()
    empty.channel().finish({ transcript: { text: '  ', seconds: 0 } })
    await until(() => empty.failures.length === 1)
    expect(empty.failures.map(failure => failure.kind)).toEqual([VoiceFailureKind.Empty])
  })

  test('cancel drops the stream and the channel and reports nothing', async () => {
    const { dictation, streamer, channel, texts, failures } = setup()
    await dictation.start()
    dictation.cancel()
    await new Promise(resolve => setTimeout(resolve, 20))

    expect(streamer.calls).toEqual(['start', 'cancel'])
    expect(channel().calls).toEqual(['cancel'])
    expect(texts).toEqual([])
    expect(failures).toEqual([])
    expect(dictation.state().state).toBe(VoiceDictationState.Idle)
  })

  test('a refused microphone cancels the opened channel; a refused opening never asks for the microphone', async () => {
    const denied = setup()
    denied.streamer.refuse = Object.assign(new Error('Permission denied'), { name: 'NotAllowedError' })
    await denied.dictation.start()
    expect(denied.channel().calls).toEqual(['cancel'])
    expect(denied.failures.map(failure => failure.kind)).toEqual([VoiceFailureKind.Denied])

    const off = setup()
    off.liveClient.refuse = VoiceLiveError.fromFailure({ status: 503, code: 'voice:unavailable:disabled' })
    await off.dictation.start()
    expect(off.streamer.calls).toEqual([])
    expect(off.failures.map(failure => [failure.kind, failure.status])).toEqual([[VoiceFailureKind.Unavailable, 503]])
    expect((off.dictation.state() as VoiceDictationSnapshot).interim).toBeUndefined()
  })
})

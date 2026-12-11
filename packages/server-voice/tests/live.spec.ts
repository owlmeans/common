import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { AuthenticationStage } from '@owlmeans/auth'
import { VOICE_LIVE_BYTES_PER_SECOND, VoiceLiveMessage } from '@owlmeans/common-voice'
import { ResilientError } from '@owlmeans/error'
import { makeStaticVoiceLiveProvider, makeStaticVoiceProvider } from '../src/index.js'
import type { VoiceOutcome } from '../src/index.js'
import {
  connectLive, GUARD_TOKEN, inBandAuthentication, makeLiveHarness, settleDown, SOCKET_TOKEN, until,
} from './live-context.js'
import type { LiveClient, LiveHarness } from './live-context.js'

/** An application refusal with its own 402 — what a balance gate throws from `admit`. */
class TestBalanceRefusal extends ResilientError {
  public static override typeName = 'TestLiveBalanceRefusal'
  public static httpStatus = 402

  constructor(message: string = 'out-of-tokens:voice-budget') {
    super(TestBalanceRefusal.typeName, message)
  }
}

interface Trace {
  steps: string[]
  settled: VoiceOutcome[]
  live: boolean
  refuse: boolean
  admitted: unknown[]
}

const SECOND = VOICE_LIVE_BYTES_PER_SECOND

describe('@owlmeans/server-voice — live socket', () => {
  const trace: Trace = { steps: [], settled: [], live: true, refuse: false, admitted: [] }
  const reported = makeStaticVoiceLiveProvider({ id: 'reported', text: '  Plan a to-do app ', deltas: ['Plan', ' a', ' to-do'], seconds: 7 })
  const metered = makeStaticVoiceLiveProvider({ id: 'metered', text: 'Hello there' })
  let harness: LiveHarness
  const clients: LiveClient[] = []

  const client = async (): Promise<LiveClient> => {
    const live = connectLive(harness.url({ token: GUARD_TOKEN }))
    clients.push(live)
    expect(await live.opened).toBe(true)

    return live
  }

  const open = async (provider: string = 'metered', hints: Record<string, string> = {}): Promise<LiveClient> => {
    const live = await client()
    await live.send(VoiceLiveMessage.Start, { scope: provider, ...hints })
    await until(() => live.frames.length > 0)

    return live
  }

  beforeAll(async () => {
    harness = await makeLiveHarness('relay', {
      providers: [reported, metered],
      recording: [makeStaticVoiceProvider({ text: 'file' })],
      hooks: {
        enabled: async () => { trace.steps.push('enabled'); return true },
        live: async () => { trace.steps.push('live'); return trace.live },
        admit: async (request, query) => {
          trace.steps.push('admit')
          trace.admitted.push({ auth: request.auth?.userId, scope: query.scope })
          if (trace.refuse) throw new TestBalanceRefusal()
          return { scope: query.scope }
        },
        options: async (_request, query) => {
          trace.steps.push('options')
          return { provider: query.scope, model: 'live-model', keywords: ['OwlMeans'] }
        },
        settle: async (_request, _admission, outcome) => { trace.steps.push('settle'); trace.settled.push(outcome) },
        limits: { maxSeconds: 2, idleMs: 400 },
      },
    })
  })
  afterAll(async () => {
    clients.forEach(live => live.close())
    await harness.close()
  })

  const reset = (): void => {
    trace.steps = []
    trace.settled = []
    trace.admitted = []
    trace.live = true
    trace.refuse = false
  }

  test('start runs enabled, live, admit and options, opens the provider and answers ready', async () => {
    reset()
    const live = await open('metered', { language: 'pl' })

    expect(live.frames).toEqual([{ event: VoiceLiveMessage.Ready, payload: { maxSeconds: 2 } }])
    expect(trace.steps).toEqual(['enabled', 'live', 'admit', 'options'])
    expect(trace.admitted).toEqual([{ auth: 'person-1', scope: 'metered' }])
    expect(metered.sessions.at(-1)?.options).toMatchObject({ model: 'live-model', language: 'pl', keywords: ['OwlMeans'] })
  })

  test('a refusal of admit is an error frame before the provider opens; the socket stays open', async () => {
    reset()
    const before = metered.sessions.length
    trace.refuse = true
    const live = await open()

    expect(live.frames).toEqual([{ event: VoiceLiveMessage.Error, payload: { status: 402, code: 'out-of-tokens:voice-budget' } }])
    expect(trace.steps).toEqual(['enabled', 'live', 'admit'])
    expect(metered.sessions.length).toBe(before)

    trace.refuse = false
    await live.send(VoiceLiveMessage.Start, { scope: 'metered' })
    await until(() => live.frames.length === 2)
    expect(live.frames[1]).toEqual({ event: VoiceLiveMessage.Ready, payload: { maxSeconds: 2 } })
  })

  test('live switched off is a 503 before admit', async () => {
    reset()
    trace.live = false
    const live = await open()

    expect(live.frames).toEqual([{ event: VoiceLiveMessage.Error, payload: { status: 503, code: 'voice:unavailable:disabled' } }])
    expect(trace.steps).toEqual(['enabled', 'live'])
  })

  test('stop settles the provider\'s reported seconds and answers the trimmed text; deltas flow in order', async () => {
    reset()
    const live = await open('reported')
    await live.stream(SECOND / 2)
    await until(() => live.of(VoiceLiveMessage.Delta).length === 3)
    await live.send(VoiceLiveMessage.Stop)
    await until(() => live.of(VoiceLiveMessage.Done).length === 1)

    expect(live.of(VoiceLiveMessage.Delta).map(frame => frame.payload.text)).toEqual(['Plan', ' a', ' to-do'])
    expect(live.of(VoiceLiveMessage.Done)[0].payload).toEqual({ text: 'Plan a to-do app', seconds: 7 })
    expect(trace.settled).toEqual([{
      provider: 'reported', model: 'live-model', seconds: 7, usage: { seconds: 7 }, bytes: SECOND / 2, type: 'audio/pcm', empty: false,
    }])
  })

  test('without reported seconds the metered ones are billed, rounded up', async () => {
    reset()
    const live = await open()
    await live.stream(SECOND * 1.5)
    await live.send(VoiceLiveMessage.Stop)
    await until(() => live.of(VoiceLiveMessage.Done).length === 1)

    expect(live.of(VoiceLiveMessage.Done)[0].payload).toEqual({ text: 'Hello there', seconds: 2 })
    expect(trace.settled[0]).toMatchObject({ seconds: 2, bytes: SECOND * 1.5, usage: {} })
  })

  test('at maxSeconds forwarding stops and the session finishes by itself', async () => {
    reset()
    const live = await open()
    await live.stream(SECOND * 3)
    await until(() => live.of(VoiceLiveMessage.Done).length === 1)
    await settleDown()

    expect(metered.sessions.at(-1)?.bytes).toBe(SECOND * 2)
    expect(trace.settled).toHaveLength(1)
    expect(trace.settled[0]).toMatchObject({ seconds: 2, bytes: SECOND * 2 })
    expect(live.of(VoiceLiveMessage.Error)).toHaveLength(0)
  })

  test('no audio for idleMs finishes the session', async () => {
    reset()
    const live = await open()
    await live.stream(SECOND / 4)
    await until(() => live.of(VoiceLiveMessage.Done).length === 1, 2_000)

    expect(live.of(VoiceLiveMessage.Done)[0].payload).toEqual({ text: 'Hello there', seconds: 1 })
    expect(trace.settled[0]).toMatchObject({ seconds: 1, bytes: SECOND / 4 })
  })

  test('a stop with no audio answers empty text and settles nothing', async () => {
    reset()
    const live = await open()
    await live.send(VoiceLiveMessage.Stop)
    await until(() => live.of(VoiceLiveMessage.Done).length === 1)

    expect(live.of(VoiceLiveMessage.Done)[0].payload).toEqual({ text: '', seconds: 0 })
    expect(trace.settled).toHaveLength(0)
  })

  test('cancel settles any audio the provider received — at least a second; none without audio', async () => {
    reset()
    const silent = await open()
    await silent.send(VoiceLiveMessage.Cancel)
    await until(() => metered.sessions.at(-1)?.cancelled === true)
    await settleDown()
    expect(trace.settled).toHaveLength(0)

    const short = await open()
    await short.stream(SECOND / 2)
    await short.send(VoiceLiveMessage.Cancel)
    await until(() => trace.settled.length === 1)
    expect(trace.settled[0]).toMatchObject({ provider: 'metered', model: 'live-model', seconds: 1, bytes: SECOND / 2, usage: {}, empty: true })
    expect(metered.sessions.at(-1)?.cancelled).toBe(true)

    const long = await open()
    await long.stream(SECOND * 1.2)
    await long.send(VoiceLiveMessage.Cancel)
    await until(() => trace.settled.length === 2)

    expect(trace.settled[1]).toMatchObject({ provider: 'metered', model: 'live-model', seconds: 2, bytes: SECOND * 1.2, usage: {}, empty: true })
    expect(metered.sessions.at(-1)?.cancelled).toBe(true)
    expect(long.of(VoiceLiveMessage.Done)).toHaveLength(0)
  })

  test('a closed socket drops the session like cancel', async () => {
    reset()
    const live = await open()
    await live.stream(SECOND)
    await settleDown()
    live.close()
    await until(() => trace.settled.length === 1)

    expect(trace.settled[0]).toMatchObject({ seconds: 1, bytes: SECOND, empty: true })
    expect(metered.sessions.at(-1)?.cancelled).toBe(true)
  })

  test('one session per socket: a second start while one runs is a 409; after done a new one opens', async () => {
    reset()
    const live = await open()
    await live.send(VoiceLiveMessage.Start, { scope: 'metered' })
    await until(() => live.frames.length === 2)
    expect(live.frames[1]).toEqual({ event: VoiceLiveMessage.Error, payload: { status: 409, code: 'voice:busy:session' } })

    await live.stream(SECOND / 2)
    await live.send(VoiceLiveMessage.Stop)
    await until(() => live.of(VoiceLiveMessage.Done).length === 1)
    await live.send(VoiceLiveMessage.Start, { scope: 'metered' })
    await until(() => live.of(VoiceLiveMessage.Ready).length === 2)
  })

  test('a malformed frame ends the session with a 415; a malformed start is a 400', async () => {
    reset()
    const live = await open()
    await live.send(VoiceLiveMessage.Audio, { audio: Buffer.alloc(3, 1).toString('base64') })
    await until(() => live.of(VoiceLiveMessage.Error).length === 1)
    expect(live.of(VoiceLiveMessage.Error)[0].payload).toEqual({ status: 415, code: 'voice:unsupported-type:pcm' })
    expect(metered.sessions.at(-1)?.cancelled).toBe(true)

    await live.send(VoiceLiveMessage.Start, { language: 'not a tag' })
    await until(() => live.of(VoiceLiveMessage.Error).length === 2)
    expect(live.of(VoiceLiveMessage.Error)[1].payload).toEqual({ status: 400, code: 'voice:malformed:start' })
  })

  test('options reports live as the hook says', async () => {
    reset()
    expect(await harness.options()).toMatchObject({ enabled: true, live: true })
    trace.live = false
    expect(await harness.options()).toMatchObject({ enabled: true, live: false })
  })
})

describe('@owlmeans/server-voice — live provider failures', () => {
  const settled: VoiceOutcome[] = []
  const failing = {
    open: makeStaticVoiceLiveProvider({ id: 'fail-open', text: 'x', fail: 'open' }),
    stream: makeStaticVoiceLiveProvider({ id: 'fail-stream', text: 'x', fail: 'stream' }),
    finish: makeStaticVoiceLiveProvider({ id: 'fail-finish', text: 'x', fail: 'finish' }),
  }
  let harness: LiveHarness

  beforeAll(async () => {
    harness = await makeLiveHarness('failures', {
      providers: Object.values(failing),
      hooks: {
        options: async (_request, query) => ({ provider: query.scope }),
        settle: async (_request, _admission, outcome) => { settled.push(outcome) },
      },
    })
  })
  afterAll(async () => { await harness.close() })

  const session = async (provider: string): Promise<LiveClient> => {
    const live = connectLive(harness.url({ token: GUARD_TOKEN }))
    expect(await live.opened).toBe(true)
    await live.send(VoiceLiveMessage.Start, { scope: provider })
    await until(() => live.frames.length > 0)

    return live
  }

  test('a provider that cannot open is a 502', async () => {
    const live = await session('fail-open')
    expect(live.frames).toEqual([{ event: VoiceLiveMessage.Error, payload: { status: 502, code: 'voice:provider-failed:fail-open' } }])
    live.close()
  })

  test('a provider failing while audio flows is a 502 at once and is never settled', async () => {
    const live = await session('fail-stream')
    await live.stream(SECOND * 2)
    await until(() => live.of(VoiceLiveMessage.Error).length === 1)
    await live.send(VoiceLiveMessage.Stop)
    await settleDown()

    expect(live.of(VoiceLiveMessage.Error)[0].payload).toEqual({ status: 502, code: 'voice:provider-failed:fail-stream' })
    expect(live.of(VoiceLiveMessage.Done)).toHaveLength(0)
    expect(failing.stream.sessions[0].cancelled).toBe(true)
    expect(settled).toHaveLength(0)
    live.close()
  })

  test('a provider failing to finish is a 502 and is never settled', async () => {
    const live = await session('fail-finish')
    await live.stream(SECOND * 1.5)
    await live.send(VoiceLiveMessage.Stop)
    await until(() => live.of(VoiceLiveMessage.Error).length === 1)

    expect(live.of(VoiceLiveMessage.Error)[0].payload).toEqual({ status: 502, code: 'voice:provider-failed:fail-finish' })
    expect(settled).toHaveLength(0)
    live.close()
  })

  test('a guarded live route refuses an upgrade without the guard\'s credential', async () => {
    const live = connectLive(harness.url())
    expect(await live.opened).toBe(false)
  })

  test('without a recording provider dictation is off, and so is live', async () => {
    expect(await harness.options()).toMatchObject({ enabled: false, live: false })
  })
})

describe('@owlmeans/server-voice — live socket with in-band authentication', () => {
  const provider = makeStaticVoiceLiveProvider({ id: 'in-band', text: 'Signed in' })
  const admitted: unknown[] = []
  let harness: LiveHarness

  beforeAll(async () => {
    harness = await makeLiveHarness('in-band', {
      inBand: true,
      providers: [provider],
      hooks: {
        connect: (conn, request) => { conn.authenticate = inBandAuthentication(conn, request) },
        admit: async request => { admitted.push(request.auth?.userId); return null },
      },
    })
  })
  afterAll(async () => { await harness.close() })

  test('the route hangs under the socket base; frames before authentication close the socket', async () => {
    expect(harness.tree.live.route.route.path).toBe('/voice/live')
    const live = connectLive(harness.url())
    expect(await live.opened).toBe(true)
    await live.send(VoiceLiveMessage.Start, {})

    expect(await live.closed).toBe(1008)
    expect(provider.sessions).toHaveLength(0)
  })

  test('after the in-band authentication the hooks see the person and the session runs', async () => {
    const live = connectLive(harness.url())
    expect(await live.opened).toBe(true)
    await live.connection.auth(AuthenticationStage.Authenticate, { token: SOCKET_TOKEN })
    await live.send(VoiceLiveMessage.Start, {})
    await until(() => live.of(VoiceLiveMessage.Ready).length === 1)
    await live.stream(SECOND / 2)
    await live.send(VoiceLiveMessage.Stop)
    await until(() => live.of(VoiceLiveMessage.Done).length === 1)

    expect(admitted).toEqual(['person-2'])
    expect(live.of(VoiceLiveMessage.Done)[0].payload).toEqual({ text: 'Signed in', seconds: 1 })
    live.close()
  })
})

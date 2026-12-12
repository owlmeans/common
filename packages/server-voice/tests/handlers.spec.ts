import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { VOICE_AUDIO_TYPES, VOICE_LIMITS } from '@owlmeans/common-voice'
import type { VoiceOptions } from '@owlmeans/common-voice'
import { ResilientError } from '@owlmeans/error'
import { makeStaticVoiceProvider } from '../src/index.js'
import type { VoiceOutcome, VoiceProvider } from '../src/index.js'
import { makeVoiceHarness, recording } from './context.js'
import type { VoiceHarness } from './context.js'

/** An application refusal with its own 402 — what a balance gate throws from `admit`. */
class TestBalanceRefusal extends ResilientError {
  public static override typeName = 'TestBalanceRefusal'
  public static httpStatus = 402

  constructor(message: string = 'budget') {
    super(TestBalanceRefusal.typeName, message)
  }
}

interface Trace {
  steps: string[]
  settled: VoiceOutcome[]
  enabled: boolean
  refuse: boolean
}

describe('@owlmeans/server-voice — transcribe handler', () => {
  const trace: Trace = { steps: [], settled: [], enabled: true, refuse: false }
  const provider = makeStaticVoiceProvider({ text: '  Plan a to-do app  ', language: 'en' })
  let harness: VoiceHarness

  beforeAll(async () => {
    harness = await makeVoiceHarness('order', {
      providers: [provider],
      maxBytes: 200_000,
      hooks: {
        enabled: async () => { trace.steps.push('enabled'); return trace.enabled },
        admit: async (_request, query) => {
          trace.steps.push('admit')
          if (trace.refuse) throw new TestBalanceRefusal()
          return { scope: query.scope ?? null }
        },
        options: async (_request, _query, admission) => {
          trace.steps.push('options')
          return { keywords: ['OwlMeans'], prompt: JSON.stringify(admission) }
        },
        settle: async (_request, _admission, outcome) => { trace.steps.push('settle'); trace.settled.push(outcome) },
        limits: { maxSeconds: 10, maxBytes: 150_000 },
      },
    })
  })
  afterAll(async () => { await harness.close() })

  const reset = (): void => {
    trace.steps = []
    trace.settled = []
    trace.enabled = true
    trace.refuse = false
    provider.calls.length = 0
  }

  test('a recording goes through enabled, admit, options, the provider and settle, and answers the trimmed text', async () => {
    reset()
    const res = await harness.post(recording('webm', 32_000), 'audio/webm', { seconds: 4.5, language: 'en', scope: 'p1' })

    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ text: 'Plan a to-do app', seconds: 4.5, language: 'en' })
    expect(trace.steps).toEqual(['enabled', 'admit', 'options', 'settle'])
    expect(provider.calls).toHaveLength(1)
    expect(provider.calls[0].audio).toMatchObject({ type: 'audio/webm', filename: 'voice.webm', seconds: 4.5 })
    expect(provider.calls[0].audio.bytes.byteLength).toBe(32_000)
    expect(provider.calls[0].options).toMatchObject({ language: 'en', keywords: ['OwlMeans'], prompt: '{"scope":"p1"}' })
    expect(trace.settled[0]).toEqual({
      provider: 'static', model: 'static', seconds: 4.5, usage: {}, bytes: 32_000, type: 'audio/webm', empty: false,
    })
  })

  test('the billed seconds: the larger of the client measure and the size floor, clamped to [1, maxSeconds]', async () => {
    reset()
    // 64 000 bytes at 256 kbit/s cannot be shorter than 2 s — a smaller client measure loses.
    await harness.post(recording('ogg', 64_000), 'audio/ogg', { seconds: 0.5 })
    // No measure, a tiny body: the floor rounds up to one second.
    await harness.post(recording('mp4', 4_000), 'audio/mp4')
    // A measure inside the tolerance past maxSeconds is billed at maxSeconds.
    await harness.post(recording('wav', 4_000), 'audio/wav', { seconds: 11.5 })

    expect(trace.settled.map(outcome => outcome.seconds)).toEqual([2, 1, 10])
  })

  test('an empty body answers 400 after admit, without a provider call or a charge', async () => {
    reset()
    const res = await harness.post(recording('webm', VOICE_LIMITS.minBytes - 1), 'audio/webm')

    expect(res.status).toBe(400)
    expect(trace.steps).toEqual(['enabled', 'admit'])
    expect(provider.calls).toHaveLength(0)
  })

  test('too long by the client measure, by the size floor or by bytes answers 413 without a provider call', async () => {
    reset()
    // Past maxSeconds 10 plus the 2 s tolerance.
    const byMeasure = await harness.post(recording('webm', 4_000), 'audio/webm', { seconds: 12.5 })
    // Past the hook's 150 000-byte ceiling, then past the route's own 200 000.
    const byBytes = await harness.post(recording('webm', 160_000), 'audio/webm')
    const byRoute = await harness.post(recording('webm', 210_000), 'audio/webm')

    expect([byMeasure.status, byBytes.status, byRoute.status]).toEqual([413, 413, 413])
    expect(provider.calls).toHaveLength(0)
    expect(trace.settled).toHaveLength(0)
  })

  test('a body larger than its duration can hold answers 413 whatever the client measured', async () => {
    const short = makeStaticVoiceProvider({ text: 'x' })
    const floor = await makeVoiceHarness('floor', { providers: [short], hooks: { limits: { maxSeconds: 1 } } })
    try {
      // 100 000 bytes at 256 kbit/s last at least 3.125 s — past 1 s plus the tolerance.
      const res = await floor.post(recording('webm', 100_000), 'audio/webm', { seconds: 1 })

      expect(res.status).toBe(413)
      expect(short.calls).toHaveLength(0)
    } finally {
      await floor.close()
    }
  })

  test('a body whose head is not the container its type claims, or a type outside the list, answers 415', async () => {
    reset()
    const noise = await harness.post(recording('noise', 4_000), 'audio/webm')
    const mislabelled = await harness.post(recording('ogg', 4_000), 'audio/webm')
    const video = await harness.post(recording('mp4', 4_000), 'video/mp4')

    expect([noise.status, mislabelled.status, video.status]).toEqual([415, 415, 415])
    expect(provider.calls).toHaveLength(0)
  })

  test('an admit refusal is answered as it is, before the body is read and without a provider call', async () => {
    reset()
    trace.refuse = true
    const res = await harness.post(recording('webm', 32_000), 'audio/webm')

    expect(res.status).toBe(402)
    expect(trace.steps).toEqual(['enabled', 'admit'])
    expect(provider.calls).toHaveLength(0)
  })

  test('dictation switched off answers 503 before admit', async () => {
    reset()
    trace.enabled = false
    const res = await harness.post(recording('webm', 32_000), 'audio/webm')

    expect(res.status).toBe(503)
    expect(trace.steps).toEqual(['enabled'])
  })

  test('options reports the ceilings, the accepted types and whether dictation is on', async () => {
    reset()
    const on = await (await harness.options()).json()
    trace.enabled = false
    const off = await (await harness.options()).json() as VoiceOptions

    expect(on).toEqual({ enabled: true, maxSeconds: 10, maxBytes: 150_000, types: [...VOICE_AUDIO_TYPES] })
    expect(off.enabled).toBe(false)
  })
})

describe('@owlmeans/server-voice — providers', () => {
  test('a provider failure answers 502 and settles nothing; a reported duration is what is billed', async () => {
    const settled: VoiceOutcome[] = []
    let failing = true
    const flaky: VoiceProvider = {
      id: 'flaky',
      transcribe: async () => {
        if (failing) throw new Error('upstream 500')
        return { text: 'ok', model: 'm1', usage: { seconds: 7 } }
      },
    }
    const harness = await makeVoiceHarness('failure', {
      providers: [flaky], hooks: { settle: async (_request, _admission, outcome) => { settled.push(outcome) } },
    })
    try {
      const failed = await harness.post(recording('webm', 4_000), 'audio/webm', { seconds: 3 })
      expect(failed.status).toBe(502)
      // The provider's failure is wrapped as `VoiceProviderError` (502); a 5xx body is an incident id, never the upstream detail.
      expect(await failed.text()).not.toContain('upstream 500')
      expect(settled).toHaveLength(0)

      failing = false
      const served = await harness.post(recording('webm', 4_000), 'audio/webm', { seconds: 3 })
      expect(await served.json()).toEqual({ text: 'ok', seconds: 7 })
      expect(settled[0]).toMatchObject({ provider: 'flaky', model: 'm1', seconds: 7, usage: { seconds: 7 } })
    } finally {
      await harness.close()
    }
  })

  test('without a ready provider dictation is off: options says so and transcribe answers 503', async () => {
    const unconfigured: VoiceProvider = { id: 'keyless', ready: () => false, transcribe: async () => { throw new Error('unreachable') } }
    const keyless = await makeVoiceHarness('keyless', { providers: [unconfigured] })
    const hostless = await makeVoiceHarness('hostless', { noHost: true })
    try {
      expect((await (await keyless.options()).json() as VoiceOptions).enabled).toBe(false)
      expect((await keyless.post(recording('webm'), 'audio/webm')).status).toBe(503)
      expect((await (await hostless.options()).json() as VoiceOptions).enabled).toBe(false)
      expect((await hostless.post(recording('webm'), 'audio/webm')).status).toBe(503)
    } finally {
      await keyless.close()
      await hostless.close()
    }
  })
})

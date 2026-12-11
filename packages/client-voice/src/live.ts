import { VoiceLiveError, VoiceLiveMessage } from '@owlmeans/common-voice'
import type {
  VoiceLiveDelta, VoiceLiveDone, VoiceLiveFailure, VoiceLiveReady, VoiceLiveStart, VoiceProtocols, VoiceTranscript,
} from '@owlmeans/common-voice'
import type { ClientEntrypoint } from '@owlmeans/client-entrypoint'
import { socketClientHelper } from '@owlmeans/client-socket'
import type { BasicConfig, BasicContext } from '@owlmeans/context'
import { MessageType } from '@owlmeans/socket'
import type { Connection, EventMessage } from '@owlmeans/socket'
import {
  VOICE_LIVE_CANCELLED, VOICE_LIVE_CLOSED, VOICE_LIVE_DONE_TIMEOUT_MS, VOICE_LIVE_READY_TIMEOUT_MS, VOICE_LIVE_TIMEOUT,
} from './consts.js'
import { VOICE_LIVE_ENDED_EVENTS } from './live/consts.js'
import type { VoiceLiveChannel, VoiceLiveClient, VoiceLiveClientOptions } from './live/types.js'
import { voiceBase64Utils } from './utils/base64.js'

/**
 * Live dictation over a voice tree's `live` socket, bound in the context with client entrypoints. One
 * socket per session, closed once it ends: `open` connects, authenticates (when the application
 * says how), sends `start` and waits for `ready`; the channel sends audio frames, collects deltas
 * through `onDelta`, and `stop` answers the `done` transcript.
 */
export const makeVoiceLiveClient = (
  ctx: BasicContext<BasicConfig>, protocols: VoiceProtocols, options: VoiceLiveClientOptions = {},
): VoiceLiveClient => {
  const readyTimeoutMs = options.readyTimeoutMs ?? VOICE_LIVE_READY_TIMEOUT_MS
  const doneTimeoutMs = options.doneTimeoutMs ?? VOICE_LIVE_DONE_TIMEOUT_MS
  // One socket per session, detached from the shared socket status: a refused, failed or ended session
  // never reads as the page's connection lost (web-panel's `SocketReloadDialog`).
  const connect = options.connect ?? (async (): Promise<Connection> => await socketClientHelper.ws(
    ctx.entrypoint<ClientEntrypoint<string>>(protocols.live as never), undefined, { reconnect: false, track: false },
  ))

  const open: VoiceLiveClient['open'] = async ({ scope, language, onDelta }) => {
    let ended = false
    let stopping = false
    let connection: Connection | null = null
    let deadline: ReturnType<typeof setTimeout> | null = null
    let resolveReady: (ready: VoiceLiveReady) => void = () => undefined
    let rejectReady: (error: Error) => void = () => undefined
    const ready = new Promise<VoiceLiveReady>((resolve, reject) => { resolveReady = resolve; rejectReady = reject })
    let resolveResult: (transcript: VoiceTranscript) => void = () => undefined
    let rejectResult: (error: Error) => void = () => undefined
    const result = new Promise<VoiceTranscript>((resolve, reject) => { resolveResult = resolve; rejectResult = reject })
    // Rejected results nobody awaits (a cancelled session) must not surface as unhandled.
    result.catch(() => undefined)
    ready.catch(() => undefined)

    const clear = (): void => {
      if (deadline != null) clearTimeout(deadline)
      deadline = null
    }

    const end = (outcome: { transcript: VoiceTranscript } | { error: Error }): void => {
      if (ended) return
      ended = true
      clear()
      if ('error' in outcome) {
        rejectReady(outcome.error)
        rejectResult(outcome.error)
      } else {
        rejectReady(new VoiceLiveError(VOICE_LIVE_CLOSED))
        resolveResult(outcome.transcript)
      }
      const held = connection
      connection = null
      void held?.close().catch(() => undefined)
    }

    const arm = (ms: number): void => {
      clear()
      deadline = setTimeout(() => { end({ error: new VoiceLiveError(VOICE_LIVE_TIMEOUT) }) }, ms)
    }

    const notify = (event: VoiceLiveMessage, payload: object): void => {
      if (ended || connection == null) return
      void connection.notify(event, payload).catch(() => undefined)
    }

    arm(readyTimeoutMs)
    try {
      const opened = await Promise.race([
        connect().catch(() => { throw new VoiceLiveError(VOICE_LIVE_CLOSED) }),
        ready.then(() => null, () => null),
      ])
      if (opened == null || ended) {
        // Timed out while connecting: whatever opens later is closed at once.
        if (opened != null) void opened.close().catch(() => undefined)
        throw await ready.catch((error: Error) => error)
      }
      connection = opened
      connection.observe<VoiceLiveReady>(VoiceLiveMessage.Ready, async message => {
        if (!ended) resolveReady(message.payload)
      })
      connection.observe<VoiceLiveDelta>(VoiceLiveMessage.Delta, async message => {
        if (!ended && typeof message.payload?.text === 'string') onDelta(message.payload.text)
      })
      connection.observe<VoiceLiveDone>(VoiceLiveMessage.Done, async message => {
        end({ transcript: { text: message.payload?.text ?? '', seconds: message.payload?.seconds ?? 0 } })
      })
      connection.observe<VoiceLiveFailure>(VoiceLiveMessage.Error, async message => {
        end({ error: VoiceLiveError.fromFailure(message.payload) })
      })
      connection.listen(async raw => {
        const message = raw as EventMessage<unknown>
        if (typeof raw === 'object' && message.type === MessageType.System && VOICE_LIVE_ENDED_EVENTS.includes(message.event)) {
          end({ error: new VoiceLiveError(VOICE_LIVE_CLOSED) })
        }
      })
      // Before `start` the readiness only rejects — a socket closed by a refused authentication, the deadline.
      await Promise.race([options.authenticate?.(connection), ready])
      const start: VoiceLiveStart = {
        ...(scope != null && scope !== '' ? { scope } : {}),
        ...(language != null && language !== '' ? { language } : {}),
      }
      notify(VoiceLiveMessage.Start, start)
      const { maxSeconds } = await ready
      clear()

      const channel: VoiceLiveChannel = {
        maxSeconds,
        result,
        send: pcm => {
          if (stopping || pcm.byteLength === 0) return
          notify(VoiceLiveMessage.Audio, { audio: voiceBase64Utils.encode(pcm) })
        },
        stop: async () => {
          if (!stopping && !ended) {
            stopping = true
            notify(VoiceLiveMessage.Stop, {})
            arm(doneTimeoutMs)
          }

          return await result
        },
        cancel: () => {
          if (ended) return
          notify(VoiceLiveMessage.Cancel, {})
          end({ error: new VoiceLiveError(VOICE_LIVE_CANCELLED) })
        },
      }

      return channel
    } catch (error) {
      end({ error: error instanceof Error ? error : new VoiceLiveError(VOICE_LIVE_CLOSED) })
      throw error
    }
  }

  return { open }
}

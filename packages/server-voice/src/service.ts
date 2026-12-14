import { VoiceUnavailableError } from '@owlmeans/common-voice'
import { createService } from '@owlmeans/context'
import type { BasicConfig, BasicContext, Contextual } from '@owlmeans/context'
import { VOICE_SERVICE } from './consts.js'
import type { VoiceLiveProvider, VoiceProvider, VoiceService } from './types.js'

/**
 * Every host registered on a context, by alias. Process-wide on purpose: a host is reachable here
 * from the moment `registerService` binds it, while `context.service()` still refuses an
 * uninitialized service — which is when provider packages register, from `makeContext`.
 */
const hosts = new WeakMap<BasicContext<any>, Map<string, VoiceService>>()

/**
 * The voice host under `alias`: the providers by id, `transcribe` dispatching to the named or the
 * active (most recently registered) one, and the live providers beside them, kept apart. It runs
 * every registered provider's `init` while the context initializes.
 */
export const createVoiceService = (alias: string = VOICE_SERVICE): VoiceService => {
  const providers = new Map<string, VoiceProvider>()
  let selected: VoiceProvider | null = null
  const liveProviders = new Map<string, VoiceLiveProvider>()
  let selectedLive: VoiceLiveProvider | null = null

  const register: VoiceService['register'] = provider => {
    providers.delete(provider.id)
    providers.set(provider.id, provider)
    selected = provider
  }

  const get: VoiceService['get'] = id => providers.get(id) ?? null

  const list: VoiceService['list'] = () => [...providers.values()]

  const active: VoiceService['active'] = () => selected

  const pick = (id?: string): VoiceProvider | null => id != null && id !== '' ? get(id) : active()

  const available: VoiceService['available'] = id => {
    const provider = pick(id)

    return provider != null && provider.ready?.() !== false
  }

  const transcribe: VoiceService['transcribe'] = async (audio, options = {}) => {
    const { provider: id, ...rest } = options
    const provider = pick(id)
    if (provider == null) {
      throw new VoiceUnavailableError(id ?? 'no-provider')
    }
    if (provider.ready?.() === false) {
      throw new VoiceUnavailableError(`${provider.id}:not-configured`)
    }

    return await provider.transcribe(audio, rest)
  }

  const registerLive: VoiceService['registerLive'] = provider => {
    liveProviders.delete(provider.id)
    liveProviders.set(provider.id, provider)
    selectedLive = provider
  }

  const getLive: VoiceService['getLive'] = id => liveProviders.get(id) ?? null

  const activeLive: VoiceService['activeLive'] = () => selectedLive

  const liveAvailable: VoiceService['liveAvailable'] = id => {
    const provider = id != null && id !== '' ? getLive(id) : activeLive()

    return provider != null && provider.ready?.() !== false
  }

  const service: VoiceService = createService<VoiceService>(alias, {
    register, get, list, active, available, transcribe, registerLive, getLive, activeLive, liveAvailable,
  }, current => async () => {
    for (const provider of providers.values()) {
      await provider.init?.()
    }
    current.initialized = true
  })

  // Record the host on the context that registers it, so `voiceServiceOf` finds a host registered
  // directly with `registerService` as well as one `appendVoiceService` created.
  const registerContext = service.registerContext
  service.registerContext = <T extends Contextual, C extends BasicConfig>(context: BasicContext<C>): T => {
    const byAlias = hosts.get(context) ?? new Map<string, VoiceService>()
    byAlias.set(alias, service)
    hosts.set(context, byAlias)

    return registerContext<T, C>(context)
  }

  return service
}

/**
 * The voice host under `alias` on `ctx`, registering one when the alias is free. Idempotent, and
 * safe from `makeContext` (before the context initializes) — where provider packages call it. Throws
 * when another kind of service already holds the alias.
 */
export const appendVoiceService = (ctx: BasicContext<any>, alias: string = VOICE_SERVICE): VoiceService => {
  const known = hosts.get(ctx)?.get(alias)
  if (known != null) {
    return known
  }
  if (ctx.hasService(alias)) {
    throw new SyntaxError(`voice: ${alias} is held by a service that is not a voice host`)
  }
  const host = createVoiceService(alias)
  ctx.registerService(host)

  return host
}

/**
 * The voice host registered on `ctx` under `alias` — what handlers and applications read at request
 * time. `VoiceUnavailableError` when the context has none.
 */
export const voiceServiceOf = (ctx: BasicContext<any>, alias: string = VOICE_SERVICE): VoiceService => {
  const known = hosts.get(ctx)?.get(alias)
  if (known != null) {
    return known
  }
  if (!ctx.hasService(alias)) {
    throw new VoiceUnavailableError(`no-host:${alias}`)
  }

  return ctx.service<VoiceService>(alias)
}

import { createService } from '@owlmeans/context'
import type { GuardService } from '@owlmeans/entrypoint'

/**
 * A client guard under `alias` whose authentication is the probe header `header` gives — or none, for
 * a guest. Registered under every guard alias the bound protocols name, so `authMiddleware` puts the
 * header on every guarded call exactly as a browser's session guard would.
 */
export const createProbeGuard = (alias: string, header: (() => string) | null): GuardService =>
  createService<GuardService>(alias, {
    match: async () => header != null,
    handle: async <T>() => undefined as T,
    authenticated: async () => header?.() ?? null,
  }, service => async () => { service.initialized = true })

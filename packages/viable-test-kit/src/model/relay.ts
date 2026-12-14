import { TestKitMisconfigured } from '../errors.js'
import type { FakeModel } from './types.js'

/**
 * The model handle of a process whose model endpoint is a relay (proxied mode) or otherwise not a
 * fake: nothing can be scripted and nothing is recorded, so scripting refuses naming `reason`.
 */
export const createRelayModel = (url: string, reason: string): FakeModel => {
  const refuse = async (): Promise<never> => {
    throw new TestKitMisconfigured(`model scripting is unavailable: ${reason}`)
  }

  return {
    url,
    scripted: false,
    script: refuse,
    load: refuse,
    calls: async () => [],
    unscripted: async () => [],
    reset: async () => undefined,
    assertScripted: async () => undefined,
  }
}

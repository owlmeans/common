import { TestEnv } from '@owlmeans/viable-common'
import { TestKitMisconfigured } from '../errors.js'
import { probeHelper } from '../probe.js'
import type { ProbeIdentity, ProbeTicket } from './types.js'

/** The probe identity of the ticket at `path`, read afresh on every header (the platform renews it). */
export const makeProbeIdentity = (path: string): ProbeIdentity => {
  const ticket = (): ProbeTicket => {
    const current = probeHelper.readTicket(path)
    if (current == null) {
      throw new TestKitMisconfigured(`no valid probe ticket at ${TestEnv.ProbeTicket} (missing, malformed or expired)`)
    }

    return current
  }

  return { path, ticket, header: claim => probeHelper.header(claim, ticket()) }
}

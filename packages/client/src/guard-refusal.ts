import { DISPATCHER } from '@owlmeans/auth'
import type { ClientEntrypoint } from '@owlmeans/client-entrypoint'
import { memoHelper } from '@owlmeans/context'
import type { BasicContext } from '@owlmeans/context'
import { logger } from '@owlmeans/log'
import { clientBaseOf } from './base.js'
import type { GuardRefusalHelper } from './guard-refusal/types.js'

const log = logger('client:guard')

export const makeGuardRefusalHelper = (ctx: BasicContext<any>): GuardRefusalHelper => {
  let claims = 0

  const claim: GuardRefusalHelper['claim'] = () => {
    claims++
    let released = false

    return () => {
      if (released) {
        return
      }
      released = true
      claims--
    }
  }

  const claimed: GuardRefusalHelper['claimed'] = () => claims > 0

  const refuse: GuardRefusalHelper['refuse'] = async alias => {
    if (claimed()) {
      return
    }
    const location = (globalThis as { location?: Location }).location
    if (!ctx.hasEntrypoint(DISPATCHER) || typeof location?.replace !== 'function') {
      log.warn('A guarded screen was refused with no dispatcher to send the visitor to', { alias })

      return
    }
    const dispatcher = ctx.entrypoint<ClientEntrypoint>(DISPATCHER)
    location.replace(clientBaseOf(ctx).href(dispatcher.path()))
  }

  return { claim, claimed, refuse }
}

/** The refusal of guarded screens in a context — one per context. */
export const guardRefusalOf = memoHelper.oncePer(makeGuardRefusalHelper)

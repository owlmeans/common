import type { BasicContext } from '@owlmeans/context'
import { appendOidcGuard, makeOidcClientService, makeOidcWrappingService } from '@owlmeans/server-oidc-rp'
import { makeIamGate } from './gate.js'
import { createIamLocalAnswerService } from './local-answer.js'
import type { IamLocalAnswers } from './types.js'
import type { IamServerConfig, IamServerContext } from './types.local.js'


/**
 * One-call OIDC RP setup for a server context.
 *
 * Replaces the explicit wiring pattern in the target template:
 *   context.registerService(makeOidcClientService())
 *   context.registerService(makeOidcWrappingService())
 *   context.registerService(makeOidcGate())
 *   appendOidcGuard(context)
 *
 * The OIDC provider config (discovery URL, clientId, secret) is read from
 * context.cfg.oidc.providers[] — populate it before calling appendIam().
 */
export const appendIam = <C extends IamServerConfig, T extends IamServerContext<C>>(
  context: T
): T => {
  context.registerService(makeOidcClientService())
  context.registerService(makeOidcWrappingService())
  // IAM gate under the OIDC_GATE alias: claims-first (integrated mode),
  // UMA2 fallback byte-equivalent to makeOidcGate (keycloak mode)
  context.registerService(makeIamGate())
  appendOidcGuard<C, T>(context)
  return context
}

/**
 * Register the local-answer seam (`IAM_LOCAL_ANSWER_SERVICE`): `organizations.entity` of every
 * runtime client of this context — and so `makeOrganizationResolver` — asks `answers` first and calls
 * the provider only when they answer `undefined`. Register it before the context initializes; a
 * context that never calls this keeps calling the provider for everything.
 */
export const appendIamLocalAnswer = <T extends BasicContext<any>>(context: T, answers: IamLocalAnswers): T => {
  context.registerService(createIamLocalAnswerService(answers))

  return context
}

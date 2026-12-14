import { createService } from '@owlmeans/context'
import type { OidcAccountService } from '@owlmeans/server-oidc-provider'
import { IAM_MOCK_ACCOUNT_SERVICE } from '../consts.js'
import type { IamMockServiceDeps } from './types.js'

/**
 * The provider's accounts: a persona, seen through the requesting client. `undefined` refuses — a
 * missing or disabled persona, an unknown or unprovisioned client — and sends the person back
 * through the login interaction (`@owlmeans/server-oidc-provider`'s `account_refused` check).
 *
 * The claims are resolved when they are asked for, so a grant changed after the sign-in reaches the
 * next userinfo call, as it does at the real provider.
 */
export const makeIamMockAccountService = (
  deps: Pick<IamMockServiceDeps, 'subjects'>, alias: string = IAM_MOCK_ACCOUNT_SERVICE
): OidcAccountService => createService<OidcAccountService>(alias, {
  loadById: async (_ctx, accountId, params) => {
    const clientId = params?.clientId
    if (clientId == null || clientId === '' || deps.subjects.resolve(clientId, accountId) == null) {
      return undefined
    }

    return {
      accountId,
      claims: async (_use: string, scope: string) => {
        const subject = deps.subjects.resolve(clientId, accountId)

        return subject == null
          ? { sub: accountId }
          : deps.subjects.claimsOf(subject, clientId, accountId, scope)
      },
    }
  },
})

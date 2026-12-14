import { createService } from '@owlmeans/context'
import { toClientMetadata } from '@owlmeans/server-oidc-provider'
import type { OidcAdapterService } from '@owlmeans/server-oidc-provider'
import type { Adapter, AdapterPayload } from 'oidc-provider'
import { IAM_MOCK_ADAPTER_SERVICE } from '../consts.js'
import { CLIENT_MODEL, CLIENT_SCOPE } from '../consts.local.js'
import type { IamMockAdapterDeps } from './types.js'

/**
 * The provider's storage. Every model lives in the mock's store, except the clients: those are read
 * from the directory on every lookup, so a registration — or a re-registration with new redirect
 * URIs — takes effect at once, exactly like the platform's client adapter.
 */
export const makeIamMockAdapterService = (
  deps: IamMockAdapterDeps, alias: string = IAM_MOCK_ADAPTER_SERVICE
): OidcAdapterService => {
  const none = async (): Promise<undefined> => undefined

  const clients: Adapter = {
    find: async id => {
      const client = deps.directory.clients.get(id)
      if (client == null || !client.provisioned) {
        return undefined
      }

      return {
        ...toClientMetadata({
          clientId: client.id, secret: client.secret, entityId: client.entityId, redirectUris: client.redirectUris,
          scope: CLIENT_SCOPE,
        }),
        post_logout_redirect_uris: [...client.postLogoutRedirectUris],
        subject_type: 'pairwise',
        sector_identifier_uri: deps.sector,
      } satisfies AdapterPayload
    },
    upsert: none, findByUid: none, findByUserCode: none, consume: none, destroy: none, revokeByGrantId: none,
  }

  return createService<OidcAdapterService>(alias, {
    instance: name => name === CLIENT_MODEL ? clients : deps.store.adapter(name),
  })
}

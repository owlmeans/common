import type { AbstractRequest, ResolvedEntity } from '@owlmeans/entrypoint'
import { IamError } from '@owlmeans/iam'
import type { Config, Context } from '@owlmeans/server-oidc-rp'
import { localAnswerOf } from './local-answer.js'
import { makeOrganizationScope } from './organization.js'
import { makeIamRuntimeClient } from './runtime.js'
import type { OrganizationResolver } from './resolver/types.js'

/**
 * Resolves an organization a handler names by slug — from the context's local-answer seam when it
 * answers the request, else the session's own from its claims, any other through the provider's
 * runtime API — to the request entity that organization's own people's requests carry. See
 * {@link OrganizationResolver}.
 */
export const makeOrganizationResolver = <C extends Config, T extends Context<C>>(
  context: T, request: AbstractRequest
): OrganizationResolver => {
  const scope = makeOrganizationScope<C, T>(context, request)
  const runtime = makeIamRuntimeClient<C, T>(context, request)
  const known = new Map<string, Promise<ResolvedEntity>>()

  const lookup = async (entitySlug: string): Promise<ResolvedEntity> => {
    // The context's local-answer seam before the session: a request it answers carries no provider
    // session, so reading the claims first would refuse it.
    const local = await localAnswerOf(context)?.organizationEntity(request, entitySlug)
    if (local == null) {
      // The session's own claims: exactly the entity the guard puts on that organization's requests.
      const own = (await scope.organizationsOf()).find(entity => entity.slug === entitySlug)
      if (own != null) {
        return own
      }
    }

    const answered = local ?? await runtime.organizations.entity(entitySlug)
    if (typeof answered.entityKey !== 'string' || answered.entityKey === '') {
      throw new IamError(`runtime:entity:${entitySlug}`)
    }

    return { id: answered.entityKey, slug: answered.entitySlug, iamKey: answered.entityKey }
  }

  const resolve: OrganizationResolver['resolve'] = async entitySlug => {
    const cached = known.get(entitySlug)
    if (cached != null) {
      return await cached
    }

    const attempt = lookup(entitySlug)
    known.set(entitySlug, attempt)
    // A failure is not kept: a later call in the same request asks again.
    attempt.catch(() => {
      if (known.get(entitySlug) === attempt) {
        known.delete(entitySlug)
      }
    })

    return await attempt
  }

  return { resolve }
}

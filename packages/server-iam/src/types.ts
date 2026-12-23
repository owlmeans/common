import type { InitializedService } from '@owlmeans/context'
import type { AbstractRequest } from '@owlmeans/entrypoint'
import type { IamRuntimeGrant, IamRuntimeGrantQuery, IamRuntimeGrantRequest, IamRuntimeMember, IamRuntimeMemberInvite, IamRuntimeMemberUpdate, IamRuntimeOrganization, IamRuntimeOrganizationCreate, IamRuntimeOrganizationEntity, IamRuntimeOrganizationUpdate, IamRuntimePermission } from '@owlmeans/iam'

export interface IamGateOptions {
  /**
   * Refuse a resource-scoped param on the UMA2 fallback path instead of widening it to a
   * project-wide check.
   *
   * Off by default, and deliberately so. A Keycloak-backed deployment cannot hold a resource-scoped
   * grant at all — the adapter throws `IamUnsupported('resource-scoped-grant')` — so denying would
   * lock every user out of every scoped endpoint rather than tightening anything. Turn it on only
   * where the resulting refusals are the intended outcome.
   */
  strictResourceScope?: boolean
}

/**
 * The runtime IAM API as the signed-in subject of one request: its organizations, their members,
 * the grantable definitions and the grants. Every call acts as that subject — the provider decides
 * owner and member rights from the access token, never from anything sent here.
 */
export interface IamRuntimeClient {
  accountSecurity: {
    status: () => Promise<import('@owlmeans/iam').IamAccountSecurity>
    launch: () => Promise<import('@owlmeans/iam').IamAccountSecurityLaunch>
  }
  organizations: {
    list: () => Promise<IamRuntimeOrganization[]>
    /**
     * Every organization of the calling app, for the app owner alone — the provider admits only a
     * subject holding the owner's marker permission. `owner`, `groups` and `home` describe the
     * subject's own standing in each, `owner: false` where it is no member.
     *
     * @throws {AuthForbidden} `ADMIN_REFUSAL` — the subject is not the app's owner.
     * @throws {IamError} `runtime:status:404` — a provider that predates the route; an untenanted app
     *   is the provider's 409 (`runtime:status:409`, or the rebuilt `IamOrganizationError`).
     */
    all: () => Promise<IamRuntimeOrganization[]>
    /**
     * One organization of the calling app by slug, with the frozen key its own people's requests
     * carry (what `request.entity.id` is for them) — for a member of it, or for the app's owner (the
     * marker, unbound). The answer's `entitySlug` is the CURRENT slug, even when a retired one was
     * asked. A handler resolves through `makeOrganizationResolver(context, request)`, which answers
     * the session's own organizations without a call. A context holding the local-answer seam
     * ({@link IamLocalAnswerService}) is asked first; the provider only when it answers `undefined`.
     *
     * @throws {AuthForbidden} `ORGANIZATION_REFUSAL` — neither a member nor the owner, or an
     *   organization that is not the app's: the two read alike.
     * @throws {IamError} `runtime:status:404` — a provider that predates the route.
     */
    entity: (entitySlug: string) => Promise<IamRuntimeOrganizationEntity>
    /** The subject becomes the new organization's owner. */
    create: (body?: IamRuntimeOrganizationCreate) => Promise<IamRuntimeOrganization>
    update: (entitySlug: string, body: IamRuntimeOrganizationUpdate) => Promise<IamRuntimeOrganization>
  }
  members: {
    list: (entitySlug: string) => Promise<IamRuntimeMember[]>
    /** Find-or-create by e-mail: adding an address twice answers the same member. */
    add: (entitySlug: string, invite: IamRuntimeMemberInvite) => Promise<IamRuntimeMember>
    update: (entitySlug: string, profileId: string, update: IamRuntimeMemberUpdate) => Promise<IamRuntimeMember>
    remove: (entitySlug: string, profileId: string) => Promise<void>
  }
  permissions: {
    list: (entitySlug: string) => Promise<IamRuntimePermission[]>
  }
  grants: {
    list: (entitySlug: string, query?: IamRuntimeGrantQuery) => Promise<IamRuntimeGrant[]>
    assign: (entitySlug: string, grant: IamRuntimeGrantRequest) => Promise<IamRuntimeGrant>
    revoke: (entitySlug: string, grant: IamRuntimeGrantRequest) => Promise<void>
  }
}

/**
 * The questions a local-answer seam answers instead of the provider — see
 * {@link IamLocalAnswerService}.
 */
export interface IamLocalAnswers {
  /**
   * One organization of the app by slug, as `IamRuntimeClient.organizations.entity` answers it — for
   * a request this seam owns. Asked before the provider on every call, so it must be cheap and decide
   * from the request alone.
   *
   * @returns the organization with its frozen key; `undefined` when the request is not this seam's
   *   to answer — the runtime client then asks the provider exactly as it would without a seam.
   * @throws a refusal (`AuthForbidden(ORGANIZATION_REFUSAL)`, as the provider refuses) for a request
   *   this seam owns that may not read the organization: it surfaces to the caller unchanged and the
   *   provider is never asked.
   */
  organizationEntity: (request: AbstractRequest, entitySlug: string) => Promise<IamRuntimeOrganizationEntity | undefined>
}

/**
 * The optional local-answer seam, registered under `IAM_LOCAL_ANSWER_SERVICE` (`appendIamLocalAnswer`):
 * an identity the provider does not know — a preview's stand-in that carries no provider session —
 * has its runtime questions answered by the deployment itself. Consulted only for
 * `organizations.entity` (and so by `makeOrganizationResolver`); every other runtime call always goes
 * to the provider.
 */
export interface IamLocalAnswerService extends IamLocalAnswers, InitializedService {}

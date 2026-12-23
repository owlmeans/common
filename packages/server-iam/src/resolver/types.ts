import type { ResolvedEntity } from '@owlmeans/entrypoint'

/**
 * Organizations a handler names by slug, resolved to the request entity their own people's requests
 * carry — built once per request (`makeOrganizationResolver(context, request)`), never stored.
 */
export interface OrganizationResolver {
  /**
   * The organization the slug names, keyed exactly as its own members' `request.entity` is: `id` and
   * `iamKey` are its frozen IAM key, `slug` its current slug (a retired one resolves to it). An
   * organization in the session's own claims answers from them without a call; any other is asked of
   * the provider's runtime API, which answers a member of it or the app's owner alone. A context
   * holding the local-answer seam (`IamLocalAnswerService`) is asked before both, and a refusal it
   * throws surfaces as is. Answers are kept for the life of this object only.
   *
   * Never falls back to the slug: a key that cannot be read is a failure, so no record is ever
   * written under a name a rename would orphan.
   *
   * @throws {AuthForbidden} `ORGANIZATION_REFUSAL` — the subject is neither a member nor the app's
   *   owner, or the organization is not the app's.
   * @throws {IamError} `runtime:status:404` — a provider that predates the route; `runtime:entity:<slug>`
   *   — an answer without a key.
   * @throws {AuthorizationError} — the request carries no session.
   */
  resolve: (entitySlug: string) => Promise<ResolvedEntity>
}

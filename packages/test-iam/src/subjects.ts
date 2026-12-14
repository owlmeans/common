import type { PermissionSet } from '@owlmeans/auth'
import { IamDefaultClass, IamGrantMode, IamGrantOrigin } from '@owlmeans/iam'
import type { IamGrant, IamMember, IamMembershipInfo, IamSubject } from '@owlmeans/iam'
import {
  EMAIL_SCOPE, ORGANIZATIONS_CLAIM, ORGANIZATIONS_SCOPE, PERMISSIONS_CLAIM, PERMISSIONS_SCOPE,
} from '@owlmeans/oidc'
import type { OidcOrganizationClaim, OidcPermissionSetClaim } from '@owlmeans/oidc'
import type { IamMockDirectory } from './directory/types.js'
import type { IamMockClientRecord } from './types.js'
import type { IamMockClaims, IamMockSubjects } from './subjects/types.js'
import { subjectUtils } from './utils/subject.js'

export const makeIamMockSubjects = (directory: IamMockDirectory): IamMockSubjects => {
  const isTenanted: IamMockSubjects['isTenanted'] = client =>
    client.config?.users === true || client.config?.operators === true

  const profileIdOf: IamMockSubjects['profileIdOf'] = (personaId, clientId) =>
    subjectUtils.profileIdOf(clientId, personaId)

  const personaOf: IamMockSubjects['personaOf'] = (clientId, profileId) =>
    directory.personas.list().find(persona => profileIdOf(persona.id, clientId) === profileId) ?? null

  const actingOf: IamMockSubjects['actingOf'] = (personaId, client) => {
    if (!isTenanted(client)) {
      const organization = directory.organizations.ensure(client.entityId)
      const membership = directory.memberships.get(personaId, organization.id)

      return [{ organization, owner: membership?.owner ?? false, groups: [...membership?.groups ?? []], home: true }]
    }

    return directory.memberships.of(personaId).flatMap(membership => {
      const organization = directory.organizations.get(membership.organization)

      return organization == null ? [] : [{
        organization, owner: membership.owner, groups: [...membership.groups], home: membership.home === true,
      }]
    })
  }

  const grantOf: IamMockSubjects['grantOf'] = (record, profileId, clientId, entitySlug) => ({
    profileId, clientId, permission: record.permission,
    ...(record.resources != null ? { resources: [...record.resources] } : {}),
    mode: record.resources != null ? IamGrantMode.Resources : IamGrantMode.Blanket,
    ...(entitySlug != null ? { entitySlug } : {}),
    origin: IamGrantOrigin.Direct,
  })

  const grantsOf: IamMockSubjects['grantsOf'] = (personaId, client) => {
    const profileId = profileIdOf(personaId, client.id)
    const definitions = directory.definitions.list(client.id)
    const isBound = (name: string): boolean => definitions.some(def => def.name === name && def.entityScoped === true)
    const acting = actingOf(personaId, client)
    const home = acting.find(item => item.home) ?? acting[0]
    const slugOf = (organizationId: string): string | undefined =>
      acting.find(item => item.organization.id === organizationId)?.organization.entitySlug

    const direct = directory.grants.list({ persona: personaId, clientId: client.id }).flatMap(grant => {
      const organization = grant.organization ?? (isBound(grant.permission) ? home?.organization.id : undefined)
      const entitySlug = organization != null ? slugOf(organization) : undefined
      // A grant bound to an organization the subject does not act in never reaches this client.
      if (organization != null && entitySlug == null) {
        return []
      }

      return [grantOf(grant, profileId, client.id, entitySlug)]
    })

    const defaults = definitions.flatMap(def => {
      const cls = def.defaultClass ?? IamDefaultClass.None
      const base = { profileId, clientId: client.id, permission: def.name, mode: IamGrantMode.Blanket, origin: IamGrantOrigin.Default }
      if (cls === IamDefaultClass.User && def.entityScoped !== true) {
        return [base satisfies IamGrant]
      }
      if ((cls === IamDefaultClass.Member || cls === IamDefaultClass.Owner) && def.entityScoped === true) {
        return acting.filter(item => cls === IamDefaultClass.Member || item.owner)
          .map(item => ({ ...base, entitySlug: item.organization.entitySlug }) satisfies IamGrant)
      }

      return []
    })

    return [...direct, ...defaults]
  }

  /** Every blanket grant in one set, every resource-scoped permission in one set of its own. */
  const compact = (grants: IamGrant[], clientId: string): PermissionSet[] => {
    const blanket: PermissionSet = { scope: clientId, permissions: {} }
    const scoped = new Map<string, PermissionSet>()
    grants.forEach(grant => {
      if (grant.resources == null) {
        blanket.permissions[grant.permission] = true
        return
      }
      const existing = scoped.get(grant.permission)
      if (existing == null) {
        scoped.set(grant.permission, { scope: clientId, permissions: { [grant.permission]: true }, resources: [...grant.resources] })
        return
      }
      existing.resources = [...new Set([...existing.resources ?? [], ...grant.resources])]
    })

    return [...(Object.keys(blanket.permissions).length > 0 ? [blanket] : []), ...scoped.values()]
  }

  const claimOf: IamMockSubjects['claimOf'] = item => ({
    entitySlug: item.organization.entitySlug,
    entityKey: item.organization.entityKey,
    ...(item.organization.title != null ? { title: item.organization.title } : {}),
    owner: item.owner,
    groups: [...item.groups],
    ...(item.home ? { home: true } : {}),
  })

  const membershipOf: IamMockSubjects['membershipOf'] = (claim: OidcOrganizationClaim): IamMembershipInfo => ({
    entitySlug: claim.entitySlug,
    ...(claim.title != null ? { title: claim.title } : {}),
    owner: claim.owner,
    groups: [...claim.groups ?? []],
    ...(claim.home === true ? { home: true } : {}),
  })

  const resolve: IamMockSubjects['resolve'] = (clientId, personaId) => {
    const persona = directory.personas.get(personaId)
    const client = directory.clients.get(clientId)
    if (persona == null || persona.disabled === true || client == null || !client.provisioned) {
      return null
    }
    const grants = grantsOf(persona.id, client)
    const acting = actingOf(persona.id, client)
    const permissions: OidcPermissionSetClaim[] = [
      ...compact(grants.filter(grant => grant.entitySlug == null), clientId),
      ...acting.flatMap(item => compact(grants.filter(grant => grant.entitySlug === item.organization.entitySlug), clientId)
        .map(set => ({ ...set, entitySlug: item.organization.entitySlug }))),
    ]

    return {
      profileId: profileIdOf(persona.id, clientId),
      email: persona.email,
      name: persona.name ?? persona.label,
      organizations: acting.map(claimOf),
      permissions,
    }
  }

  /** The unbound sets plus the home organization's with the binding stripped — the pre-tenancy shape. */
  const homeSets = (subject: IamSubject): PermissionSet[] => {
    const home = subject.organizations.find(organization => organization.home === true)?.entitySlug

    return subject.permissions
      .filter(set => set.entitySlug == null || set.entitySlug === home)
      .map(({ entitySlug: _, ...set }) => set)
  }

  const padded = (sets: PermissionSet[], clientId: string): PermissionSet[] =>
    sets.length > 0 ? sets : [{ scope: clientId, permissions: {} }]

  const claimsOf: IamMockSubjects['claimsOf'] = (subject, clientId, accountId, scope) => {
    const scopes = (scope ?? '').split(' ')
    const tenanted = scopes.includes(ORGANIZATIONS_SCOPE)
    const username = subjectUtils.usernameOf(subject.profileId)
    const sets = tenanted ? subject.permissions : homeSets(subject)

    return {
      // The ACCOUNT: the provider turns it into the client's pairwise subject.
      sub: accountId,
      username,
      preferred_username: username,
      ...(scopes.includes(EMAIL_SCOPE) && subject.email != null ? { email: subject.email, email_verified: true } : {}),
      ...(scopes.includes(PERMISSIONS_SCOPE) ? { [PERMISSIONS_CLAIM]: padded(sets, clientId) } : {}),
      ...(tenanted ? { [ORGANIZATIONS_CLAIM]: subject.organizations } : {}),
    } satisfies IamMockClaims
  }

  const membersOf: IamMockSubjects['membersOf'] = (organizationId, client: IamMockClientRecord) => {
    const memberOf = (personaId: string, owner: boolean, groups: string[]): IamMember[] => {
      const persona = directory.personas.get(personaId)

      return persona == null ? [] : [{
        profileId: profileIdOf(persona.id, client.id), email: persona.email,
        ...(persona.name != null ? { name: persona.name } : { name: persona.label }),
        owner, groups: [...groups],
      }]
    }
    const explicit = directory.memberships.in(organizationId)
    const members = explicit.flatMap(item => memberOf(item.persona, item.owner, item.groups))
    // A single-tenant client's subjects all act in its owning organization.
    if (!isTenanted(client) && directory.organizations.get(client.entityId)?.id === organizationId) {
      directory.personas.list()
        .filter(persona => persona.disabled !== true && !explicit.some(item => item.persona === persona.id))
        .forEach(persona => members.push(...memberOf(persona.id, false, [])))
    }

    return members
  }

  return {
    isTenanted, profileIdOf, personaOf, actingOf, grantOf, grantsOf, claimOf, membershipOf, resolve, claimsOf, membersOf,
  }
}

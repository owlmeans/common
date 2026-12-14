import { AuthRole } from '@owlmeans/auth'
import { createService } from '@owlmeans/context'
import {
  IamClientError, IamDefaultClass, IamGrantError, IamGrantMode, IamOrganizationError,
  IamPermissionError, IamRemovalPolicy, IamUnsupported, IamUserError, unsupportedFacet,
} from '@owlmeans/iam'
import type {
  IamGrant, IamGrantArgs, IamGroupFacet, IamOrganization, IamOrganizationFacet, IamPermissionDefinition,
  IamPermissionFilter, IamService, IamSubjectFacet, IamUser,
} from '@owlmeans/iam'
import { IAM_MOCK_IAM_SERVICE, IAM_MOCK_SERVICE } from '../consts.js'
import { DEFAULT_RESOURCE } from '../consts.local.js'
import type { IamMockClientRecord, IamMockGrantRecord, IamMockOrganizationRecord, IamMockPersona } from '../types.js'
import type { IamMockServiceDeps } from './types.js'

/**
 * An `IamService` over the mock's records — what an engine provisions through. The tenancy facets
 * work on the same records the runtime API serves; groups and the staff sync are not modelled and
 * refuse with `IamUnsupported`, the way a backend without them does.
 */
export const makeIamMockIamService = (
  deps: IamMockServiceDeps, alias: string = IAM_MOCK_IAM_SERVICE
): IamService => {
  const { directory, subjects } = deps

  /** The client, when it exists; it must belong to the organization named. */
  const ownedClient = (entityId: string, clientId: string): IamMockClientRecord | null => {
    const client = directory.clients.get(clientId)
    if (client == null) {
      return null
    }
    if (directory.organizations.get(entityId)?.id !== client.entityId) {
      throw new IamClientError('client:entity-mismatch')
    }

    return client
  }

  const clientOf = (entityId: string, clientId: string): IamMockClientRecord => {
    const client = ownedClient(entityId, clientId)
    if (client == null) {
      throw new IamClientError(`client:not-found:${clientId}`)
    }

    return client
  }

  const personaOf = (clientId: string, profileId: string): IamMockPersona => {
    const persona = subjects.personaOf(clientId, profileId)
    if (persona == null) {
      throw new IamUserError(`not-found:${profileId}`)
    }

    return persona
  }

  const organizationOf = (entitySlug: string): IamMockOrganizationRecord => {
    const organization = directory.organizations.get(entitySlug)
    if (organization == null) {
      throw new IamOrganizationError(`not-found:${entitySlug}`)
    }

    return organization
  }

  const wireOrganization = (organization: IamMockOrganizationRecord): IamOrganization => ({
    entitySlug: organization.entitySlug,
    ...(organization.title != null ? { title: organization.title } : {}),
    members: directory.memberships.in(organization.id).length,
  })

  const userOf = (persona: IamMockPersona, client: IamMockClientRecord): IamUser => {
    const acting = subjects.actingOf(persona.id, client)

    return {
      profileId: subjects.profileIdOf(persona.id, client.id),
      email: persona.email,
      name: persona.name ?? persona.label,
      role: AuthRole.User,
      ...(persona.disabled === true ? { disabled: true } : {}),
      grantCount: directory.grants.list({ persona: persona.id, clientId: client.id }).length,
      ...(acting.find(item => item.home) != null ? { home: acting.find(item => item.home)!.organization.entitySlug } : {}),
      memberships: acting.map(item => subjects.membershipOf(subjects.claimOf(item))),
    }
  }

  const matches = (filter: IamPermissionFilter | undefined) => (definition: IamPermissionDefinition): boolean =>
    (filter?.areas == null || filter.areas.includes(definition.area ?? null))
    && (filter?.managed == null || (definition.managed === true) === filter.managed)
    && (filter?.resourceScoped == null || (definition.resourceScoped === true) === filter.resourceScoped)
    && (filter?.entityScoped == null || (definition.entityScoped === true) === filter.entityScoped)

  const grantRecordOf = (
    persona: IamMockPersona, clientId: string, permission: string, args?: IamGrantArgs
  ): IamMockGrantRecord => {
    if (args?.mode === IamGrantMode.All || args?.mode === IamGrantMode.Inherit) {
      throw new IamGrantError(`mode:${args.mode}`)
    }
    if (args?.mode === IamGrantMode.Resources && (args.resources == null || args.resources.length < 1)) {
      throw new IamGrantError('mode:resources:empty')
    }

    return {
      persona: persona.id, clientId, permission,
      ...(args?.entitySlug != null ? { organization: organizationOf(args.entitySlug).id } : {}),
      ...(args?.resources != null && args.mode !== IamGrantMode.Blanket ? { resources: [...args.resources] } : {}),
    }
  }

  const wireGrant = (record: IamMockGrantRecord, profileId: string, clientId: string): IamGrant => subjects.grantOf(
    record, profileId, clientId,
    record.organization != null ? directory.organizations.get(record.organization)?.entitySlug : undefined,
  )

  /** What a revoke leaves of one held grant: the grant itself when untouched, `null` when nothing is left. */
  const narrowed = (
    grant: IamMockGrantRecord, mode: IamGrantMode, resources: readonly string[]
  ): IamMockGrantRecord | null => {
    if (mode === IamGrantMode.All) {
      return null
    }
    if (mode === IamGrantMode.Resources) {
      if (grant.resources == null) {
        return grant
      }
      const left = grant.resources.filter(resource => !resources.includes(resource))

      return left.length > 0 ? { ...grant, resources: left } : null
    }

    return grant.resources == null ? null : grant
  }

  const grantPermission: IamService['grantPermission'] = async (entityId, clientId, profileId, permission, args) => {
    clientOf(entityId, clientId)
    const persona = personaOf(clientId, profileId)

    return wireGrant(directory.grants.add(grantRecordOf(persona, clientId, permission, args)), profileId, clientId)
  }

  const revokePermission: IamService['revokePermission'] = async (entityId, clientId, profileId, permission, args) => {
    clientOf(entityId, clientId)
    const persona = personaOf(clientId, profileId)
    const organization = args?.entitySlug != null ? organizationOf(args.entitySlug).id : undefined
    const mode = args?.mode ?? (args?.resources != null ? IamGrantMode.Resources : IamGrantMode.Blanket)
    const held = directory.grants.list({ persona: persona.id, clientId })
      .filter(grant => grant.permission === permission && grant.organization === organization)

    held.forEach(grant => {
      const next = narrowed(grant, mode, args?.resources ?? [])
      if (next === grant) {
        return
      }
      if (grant.clientId != null) {
        directory.grants.replace(grant, next)
        return
      }
      // A grant for every client is split: each other registered client keeps it whole, this client
      // keeps what the revoke left. A client registered later does not inherit it.
      directory.grants.replace(grant, null)
      directory.clients.list().filter(client => client.id !== clientId)
        .forEach(client => { directory.grants.add({ ...grant, clientId: client.id }) })
      if (next != null) {
        directory.grants.add({ ...next, clientId })
      }
    })
  }

  const listPermissions: IamService['listPermissions'] = async (entityId, clientId, filter) => {
    ownedClient(entityId, clientId)

    return directory.definitions.list(clientId).filter(matches(filter))
  }

  const usersOf = (client: IamMockClientRecord): IamUser[] =>
    directory.personas.list().map(persona => userOf(persona, client))

  const organizations: IamOrganizationFacet = {
    list: async (entityId, clientId) => {
      const client = clientOf(entityId, clientId)
      const listed = directory.organizations.list()
        .filter(organization => organization.id === client.entityId || directory.memberships.in(organization.id).length > 0)

      return listed.map(wireOrganization)
    },

    get: async (entityId, clientId, entitySlug) => {
      clientOf(entityId, clientId)
      const organization = directory.organizations.get(entitySlug)

      return organization == null ? null : wireOrganization(organization)
    },

    create: async (entityId, clientId, args) => {
      clientOf(entityId, clientId)
      const persona = args?.profileId != null ? personaOf(clientId, args.profileId) : null
      const organization = directory.organizations.create(args?.title)
      if (persona != null) {
        directory.memberships.set({ persona: persona.id, organization: organization.id, owner: true, groups: [] })
      }

      return wireOrganization(organization)
    },

    update: async (entityId, clientId, entitySlug, update) => {
      clientOf(entityId, clientId)
      const organization = directory.organizations.rename(organizationOf(entitySlug).id, update.title)!

      return wireOrganization(organization)
    },

    members: async (entityId, clientId, entitySlug) => {
      const client = clientOf(entityId, clientId)

      return subjects.membersOf(organizationOf(entitySlug).id, client)
    },

    addMember: async (entityId, clientId, entitySlug, invite) => {
      const client = clientOf(entityId, clientId)
      const organization = organizationOf(entitySlug)
      const persona = directory.personas.invite(invite.email, {
        ...(invite.name != null ? { name: invite.name } : {}), organization: organization.id, owner: invite.owner,
      })
      const existing = directory.memberships.get(persona.id, organization.id)
      directory.memberships.set({
        persona: persona.id, organization: organization.id,
        owner: invite.owner ?? existing?.owner ?? false, groups: [...existing?.groups ?? []],
        ...(existing?.home === true ? { home: true } : {}),
      })

      return subjects.membersOf(organization.id, client).find(member => member.email === persona.email)!
    },

    updateMember: async (entityId, clientId, entitySlug, profileId, update) => {
      const client = clientOf(entityId, clientId)
      const organization = organizationOf(entitySlug)
      const persona = personaOf(clientId, profileId)
      const existing = directory.memberships.get(persona.id, organization.id)
      directory.memberships.set({
        persona: persona.id, organization: organization.id,
        owner: update.owner ?? existing?.owner ?? false, groups: [...update.groups ?? existing?.groups ?? []],
        ...(existing?.home === true ? { home: true } : {}),
      })

      return subjects.membersOf(organization.id, client).find(member => member.profileId === profileId)!
    },

    removeMember: async (entityId, clientId, entitySlug, profileId) => {
      clientOf(entityId, clientId)
      const organization = organizationOf(entitySlug)
      if (!directory.memberships.remove(personaOf(clientId, profileId).id, organization.id)) {
        throw new IamOrganizationError(`member:not-found:${profileId}`)
      }
    },
  }

  const subjectFacet: IamSubjectFacet = {
    resolve: async (clientId, accountId) => subjects.resolve(clientId, accountId),

    signIn: async (clientId, args) => {
      const client = directory.clients.get(clientId)
      const persona = directory.personas.get(args.email) ?? directory.personas.invite(args.email, {
        ...(args.name != null ? { name: args.name } : {}),
        organization: client?.entityId ?? args.email,
      })

      return { accountId: persona.id, profileId: subjects.profileIdOf(persona.id, clientId) }
    },

    identify: (clientId, accountId) => subjects.profileIdOf(accountId, clientId),
  }

  return createService<IamService>(alias, {
    getEntityAdminConfig: async entityId => ({
      entityId, clientId: IAM_MOCK_SERVICE, discoveryUrl: deps.issuer, internal: true,
    }),

    getCredentialsPair: async () => {
      throw new IamUnsupported('credentials')
    },

    getIssuerUrl: async () => deps.issuer,

    ensureClient: async (entityId, clientId, options) => {
      const existing = ownedClient(entityId, clientId)
      const config = options?.config ?? existing?.config
      const client = directory.clients.register(clientId, {
        entityId: existing?.entityId ?? entityId,
        redirectUris: [...new Set([...existing?.redirectUris ?? [], ...options?.redirectUris ?? []])],
        ...(config != null ? { config } : {}),
      })

      return { clientId: client.id, secret: client.secret, ...(client.config != null ? { config: client.config } : {}), provisioned: true }
    },

    getClient: async (entityId, clientId) => {
      const client = ownedClient(entityId, clientId)

      return client == null ? null : {
        clientId: client.id, ...(client.config != null ? { config: client.config } : {}), provisioned: client.provisioned,
      }
    },

    claimClient: async (entityId, clientId, claimant) => directory.clients.claim(clientId, entityId, claimant),

    deleteClient: async (entityId, clientId) => {
      if (ownedClient(entityId, clientId) != null) {
        directory.clients.remove(clientId)
      }
    },

    ensurePermission: async (entityId, clientId, resource = DEFAULT_RESOURCE, args) => {
      ownedClient(entityId, clientId)

      return directory.definitions.define(clientId, resource, args).name
    },

    deletePermission: async (entityId, clientId, permission, args) => {
      ownedClient(entityId, clientId)
      const names = Array.isArray(permission) ? permission : [permission]

      return names.map(name => {
        const definition = directory.definitions.get(clientId, name)
        if (definition == null) {
          return { permission: name, clientId, found: false, revoked: [] }
        }
        if (definition.managed === true && args?.managed !== true) {
          throw new IamPermissionError(`managed:${name}`)
        }
        const held = (grant: IamMockGrantRecord): boolean => grant.permission === name && grant.clientId === clientId
        if ((args?.policy ?? IamRemovalPolicy.Cascade) === IamRemovalPolicy.Refuse
          && ((definition.defaultClass ?? IamDefaultClass.None) !== IamDefaultClass.None
            || directory.grants.list({ clientId }).some(held))) {
          throw new IamPermissionError(`held:${name}`)
        }
        const revoked = directory.grants.remove(held)
          .map(grant => wireGrant(grant, subjects.profileIdOf(grant.persona, clientId), clientId))
        directory.definitions.remove(clientId, name)

        return { permission: name, clientId, found: true, revoked }
      })
    },

    normalizePermissions: async (entityId, clientId) => {
      ownedClient(entityId, clientId)

      return { clientId, renamed: [], merged: [], untouched: directory.definitions.list(clientId).map(def => def.name) }
    },

    ensureResourceOwnership: async (entityId, clientId) => {
      ownedClient(entityId, clientId)
    },

    listPermissions,

    grantPermission,

    revokePermission,

    grantBundle: async (entityId, clientId, profileIds, bundle) => {
      const names = bundle.permissions ?? (await listPermissions(entityId, clientId, bundle.filter)).map(def => def.name)
      const args: IamGrantArgs = {
        ...(bundle.mode != null ? { mode: bundle.mode } : {}),
        ...(bundle.resources != null ? { resources: bundle.resources } : {}),
        ...(bundle.entitySlug != null ? { entitySlug: bundle.entitySlug } : {}),
      }
      const granted: IamGrant[] = []
      for (const profileId of profileIds) {
        for (const name of names) {
          granted.push(await grantPermission(entityId, clientId, profileId, name, args))
        }
      }

      return granted
    },

    listGrants: async (entityId, clientId, profileId) => {
      const client = clientOf(entityId, clientId)
      const personas = profileId != null ? [personaOf(clientId, profileId)] : directory.personas.list()

      return personas.flatMap(persona => subjects.grantsOf(persona.id, client))
    },

    listUsers: async (entityId, clientId) => {
      if (clientId != null) {
        return usersOf(clientOf(entityId, clientId))
      }
      const owner = directory.organizations.get(entityId)?.id

      return directory.clients.list().filter(client => client.provisioned && client.entityId === owner).flatMap(usersOf)
    },

    getUser: async (entityId, clientId, profileId) => {
      const client = clientOf(entityId, clientId)
      const persona = subjects.personaOf(clientId, profileId)

      return persona == null ? null : userOf(persona, client)
    },

    inviteUser: async (entityId, clientId, invite) => {
      const client = clientOf(entityId, clientId)
      const persona = directory.personas.invite(invite.email, {
        ...(invite.name != null ? { name: invite.name } : {}), organization: client.entityId,
      })

      return userOf(persona, client)
    },

    updateUser: async (entityId, clientId, profileId, update) => {
      const client = clientOf(entityId, clientId)
      const persona = directory.personas.update(personaOf(clientId, profileId).id, {
        ...(update.name != null ? { name: update.name } : {}),
        ...(update.disabled != null ? { disabled: update.disabled } : {}),
      })!

      return userOf(persona, client)
    },

    removeUser: async (entityId, clientId, profileId) => {
      clientOf(entityId, clientId)
      directory.personas.remove(personaOf(clientId, profileId).id)
    },

    syncStaff: async () => {
      throw new IamUnsupported('staff')
    },

    organizations,

    groups: unsupportedFacet<IamGroupFacet>('groups'),

    subjects: subjectFacet,
  })
}

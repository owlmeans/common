import { randomBytes } from 'node:crypto'
import { IamDefaultClass, IamPermissionError, permissionNameHelper } from '@owlmeans/iam'
import type { IamPermissionDefinition } from '@owlmeans/iam'
import { IAM_MOCK_PERSONAL_PREFIX } from './consts.js'
import { EMPTY_DIRECTORY, PERSON_NAMES } from './consts.local.js'
import type { IamMockClientRecord, IamMockDirectoryState, IamMockOrganizationRecord, IamMockPersona } from './types.js'
import type {
  DirectoryClients, DirectoryDefinitions, DirectoryGrants, DirectoryMemberships, DirectoryOrganizations,
  DirectoryPersonas, IamMockDirectory,
} from './directory/types.js'
import { subjectUtils } from './utils/subject.js'

export const makeIamMockDirectory = (initial: IamMockDirectoryState = EMPTY_DIRECTORY): IamMockDirectory => {
  const state: IamMockDirectoryState = structuredClone(initial)
  const copy = <T>(value: T): T => structuredClone(value)
  const same = (left: string, right: string): boolean => left.toLowerCase() === right.toLowerCase()
  const copyOrNull = <T>(value: T | undefined): T | null => value == null ? null : copy(value)
  const orgOf = (ref: string): IamMockOrganizationRecord | undefined =>
    state.organizations.find(org => org.id === ref) ?? state.organizations.find(org => org.entitySlug === ref)

  const organizations: DirectoryOrganizations = {
    get: ref => copyOrNull(orgOf(ref)),

    ensure: (ref, title, entityKey) => {
      const found = orgOf(ref) ?? orgOf(subjectUtils.slugOf(ref))
      if (found != null) {
        return copy(found)
      }
      const created: IamMockOrganizationRecord = {
        id: ref, entitySlug: subjectUtils.slugOf(ref), entityKey: entityKey ?? subjectUtils.entityKeyOf(ref),
        ...(title != null ? { title } : {}),
      }
      state.organizations.push(created)

      return copy(created)
    },

    create: title => {
      const base = subjectUtils.slugOf(title ?? 'organization')
      let slug = base
      for (let index = 2; orgOf(slug) != null; index++) {
        slug = `${base}-${index}`
      }

      return organizations.ensure(slug, title)
    },

    rename: (id, title) => {
      const found = orgOf(id)
      if (found == null) {
        return null
      }
      found.title = title

      return copy(found)
    },

    list: () => copy(state.organizations),
  }

  const memberships: DirectoryMemberships = {
    of: persona => copy(state.memberships.filter(item => item.persona === persona)
      .sort((left, right) => Number(right.home === true) - Number(left.home === true))),

    in: organization => copy(state.memberships.filter(item => item.organization === organization)),

    get: (persona, organization) => copyOrNull(
      state.memberships.find(item => item.persona === persona && item.organization === organization)
    ),

    set: record => {
      const index = state.memberships.findIndex(
        item => item.persona === record.persona && item.organization === record.organization
      )
      if (record.home === true) {
        state.memberships.filter(item => item.persona === record.persona).forEach(item => { delete item.home })
      }
      const next = copy(record)
      if (index < 0) {
        state.memberships.push(next)
      } else {
        state.memberships[index] = next
      }

      return copy(next)
    },

    remove: (persona, organization) => {
      const before = state.memberships.length
      state.memberships = state.memberships.filter(item => !(item.persona === persona && item.organization === organization))

      return state.memberships.length < before
    },
  }

  const grants: DirectoryGrants = {
    list: filter => copy(state.grants.filter(grant =>
      (filter?.persona == null || grant.persona === filter.persona)
      && (filter?.clientId == null || grant.clientId == null || grant.clientId === filter.clientId))),

    add: record => {
      const existing = state.grants.find(grant => grant.persona === record.persona
        && grant.clientId === record.clientId && grant.permission === record.permission
        && grant.organization === record.organization
        && (grant.resources == null) === (record.resources == null))
      if (existing == null) {
        const next = copy(record)
        state.grants.push(next)

        return copy(next)
      }
      if (existing.resources != null && record.resources != null) {
        existing.resources = [...new Set([...existing.resources, ...record.resources])]
      }

      return copy(existing)
    },

    remove: match => {
      const removed = state.grants.filter(grant => match(copy(grant)))
      state.grants = state.grants.filter(grant => !removed.includes(grant))

      return copy(removed)
    },

    replace: (previous, next) => {
      const index = state.grants.findIndex(grant => grant.persona === previous.persona
        && grant.clientId === previous.clientId && grant.permission === previous.permission
        && grant.organization === previous.organization
        && (grant.resources == null) === (previous.resources == null))
      if (index < 0) {
        return
      }
      if (next == null) {
        state.grants.splice(index, 1)
      } else {
        state.grants[index] = copy(next)
      }
    },
  }

  const personaOf = (ref: string): IamMockPersona | undefined =>
    state.personas.find(persona => persona.id === ref) ?? state.personas.find(persona => same(persona.email, ref))

  /** A person's name for a persona that names none: from its id, the next one no other persona holds; else its label. */
  const personNameOf = (persona: IamMockPersona): string => {
    const held = new Set(state.personas.filter(item => item.id !== persona.id).map(item => item.name))
    let hash = 0
    for (const char of persona.id) hash = (hash * 31 + char.charCodeAt(0)) >>> 0
    for (let step = 0; step < PERSON_NAMES.length; step++) {
      const name = PERSON_NAMES[(hash + step) % PERSON_NAMES.length]!
      if (!held.has(name)) return name
    }

    return persona.label
  }

  const personas: DirectoryPersonas = {
    add: persona => {
      const next = copy(persona)
      if (next.name == null || next.name.trim() === '') next.name = personNameOf(next)
      state.personas = state.personas.filter(item => item.id !== next.id)
      state.personas.push(next)
      state.memberships = state.memberships.filter(item => item.persona !== next.id)
      state.grants = state.grants.filter(item => item.persona !== next.id)

      const home = next.organization != null
        ? organizations.ensure(next.organization)
        : organizations.ensure(`${IAM_MOCK_PERSONAL_PREFIX}${next.id}`, next.label)
      memberships.set({
        persona: next.id, organization: home.id, owner: next.organization == null ? true : next.owner === true,
        groups: [...next.groups ?? []], home: true,
      })
      next.memberships?.forEach(membership => {
        const org = organizations.ensure(membership.organization)
        if (org.id !== home.id) {
          memberships.set({
            persona: next.id, organization: org.id, owner: membership.owner === true, groups: [...membership.groups ?? []],
          })
        }
      })
      next.permissions?.forEach(item => {
        const grant = typeof item === 'string' ? { permission: item } : item
        grants.add({
          persona: next.id,
          permission: grant.permission,
          ...(grant.client != null ? { clientId: grant.client } : {}),
          ...(grant.organization != null ? { organization: organizations.ensure(grant.organization).id } : {}),
          ...(grant.resources != null ? { resources: [...grant.resources] } : {}),
        })
      })

      return copy(next)
    },

    get: ref => copyOrNull(personaOf(ref)),

    list: () => copy(state.personas),

    invite: (email, opts) => {
      const found = personaOf(email)
      if (found != null) {
        return copy(found)
      }
      const id = subjectUtils.personaIdOf(email)

      return personas.add({
        id, label: opts.name ?? email, email,
        ...(opts.name != null ? { name: opts.name } : {}),
        organization: opts.organization,
        ...(opts.owner === true ? { owner: true } : {}),
      })
    },

    update: (id, patch) => {
      const found = personaOf(id)
      if (found == null) {
        return null
      }
      if (patch.name != null) found.name = patch.name
      if (patch.disabled != null) found.disabled = patch.disabled

      return copy(found)
    },

    remove: id => {
      const before = state.personas.length
      state.personas = state.personas.filter(item => item.id !== id)
      state.memberships = state.memberships.filter(item => item.persona !== id)
      state.grants = state.grants.filter(item => item.persona !== id)

      return state.personas.length < before
    },
  }

  const clientOf = (id: string): IamMockClientRecord | undefined => state.clients.find(client => client.id === id)

  const clients: DirectoryClients = {
    register: (id, opts) => {
      const owner = organizations.ensure(opts.entityId)
      const existing = clientOf(id)
      const next: IamMockClientRecord = {
        id,
        secret: opts.secret ?? existing?.secret ?? randomBytes(24).toString('hex'),
        redirectUris: [...opts.redirectUris],
        postLogoutRedirectUris: [...opts.postLogoutRedirectUris ?? existing?.postLogoutRedirectUris ?? []],
        entityId: owner.id,
        ...(opts.config != null ? { config: copy(opts.config) } : existing?.config != null ? { config: existing.config } : {}),
        provisioned: true,
      }
      state.clients = state.clients.filter(client => client.id !== id)
      state.clients.push(next)

      return copy(next)
    },

    claim: (id, entityId, claimant) => {
      const owner = organizations.ensure(entityId)
      const existing = clientOf(id)
      if (existing != null) {
        return existing.entityId === owner.id
      }
      state.clients.push({
        id, secret: randomBytes(24).toString('hex'), redirectUris: [], postLogoutRedirectUris: [], entityId: owner.id,
        ...(claimant != null ? { claimant } : {}), provisioned: false,
      })

      return true
    },

    get: id => copyOrNull(clientOf(id)),

    list: () => copy(state.clients),

    remove: id => {
      const before = state.clients.length
      state.clients = state.clients.filter(client => client.id !== id)
      state.definitions = state.definitions.filter(item => item.clientId !== id)
      state.grants = state.grants.filter(item => item.clientId !== id)

      return state.clients.length < before
    },
  }

  const definitions: DirectoryDefinitions = {
    define: (clientId, resource, args = {}) => {
      const { permission, resourceScoped, entityScoped, title, area, managed, defaultClass } = args
      const name = permissionNameHelper.composePermissionName({ resource, action: permission })
      if (!permissionNameHelper.isPermissionName(name)) {
        throw new IamPermissionError(`selector-in-name:${name}`)
      }
      const index = state.definitions.findIndex(item => item.clientId === clientId && item.definition.name === name)
      const existing = index < 0 ? undefined : state.definitions[index].definition
      const definition: IamPermissionDefinition = {
        defaultClass: IamDefaultClass.None,
        ...existing,
        name,
        resource,
        ...(permission != null ? { action: permission } : {}),
        ...(resourceScoped != null ? { resourceScoped } : {}),
        ...(entityScoped != null ? { entityScoped } : {}),
        ...(title != null ? { title } : {}),
        ...(area != null ? { area } : {}),
        ...(managed != null ? { managed } : {}),
        ...(defaultClass != null ? { defaultClass } : {}),
      }
      // The provider's own invariants: `User` reaches every subject wherever it acts, so only an
      // unbound definition carries it; a member or an owner is one OF an organization.
      const cls = definition.defaultClass ?? IamDefaultClass.None
      if ((cls === IamDefaultClass.User && definition.entityScoped === true)
        || ((cls === IamDefaultClass.Member || cls === IamDefaultClass.Owner) && definition.entityScoped !== true)) {
        throw new IamPermissionError(`default-class:${name}`)
      }
      if (index < 0) {
        state.definitions.push({ clientId, definition })
      } else {
        state.definitions[index] = { clientId, definition }
      }

      return copy(definition)
    },

    get: (clientId, name) => copyOrNull(
      state.definitions.find(item => item.clientId === clientId && item.definition.name === name)?.definition
    ),

    list: clientId => copy(state.definitions.filter(item => item.clientId === clientId).map(item => item.definition)),

    remove: (clientId, name) => {
      const before = state.definitions.length
      state.definitions = state.definitions.filter(item => !(item.clientId === clientId && item.definition.name === name))

      return state.definitions.length < before
    },
  }

  const snapshot = (): IamMockDirectoryState => copy(state)

  return { personas, organizations, memberships, clients, definitions, grants, snapshot }
}

import type { IamPermissionArgs, IamPermissionDefinition } from '@owlmeans/iam'
import type {
  IamMockClientOptions, IamMockClientRecord, IamMockDirectoryState, IamMockGrantRecord, IamMockMembershipRecord,
  IamMockOrganizationRecord, IamMockPersona,
} from '../types.js'

/** The people the mock signs in. */
export interface DirectoryPersonas {
  /** Add or replace a persona; its memberships and direct grants are rebuilt from it. */
  add: (persona: IamMockPersona) => IamMockPersona
  /** By id or e-mail (case-insensitive). */
  get: (idOrEmail: string) => IamMockPersona | null
  list: () => IamMockPersona[]
  /** The persona with this address, created (a member of `organization`) when there is none. */
  invite: (email: string, opts: { name?: string, organization: string, owner?: boolean }) => IamMockPersona
  update: (id: string, patch: Pick<IamMockPersona, 'name' | 'disabled'>) => IamMockPersona | null
  remove: (id: string) => boolean
}

/** Organizations, looked up by record id or slug. */
export interface DirectoryOrganizations {
  get: (idOrSlug: string) => IamMockOrganizationRecord | null
  /**
   * The organization with this id or slug, created (id = the reference) when there is none — with `entityKey` as its
   * frozen key when given, else the derived one.
   */
  ensure: (ref: string, title?: string, entityKey?: string) => IamMockOrganizationRecord
  /** A new organization with a unique slug derived from its title. */
  create: (title?: string) => IamMockOrganizationRecord
  rename: (id: string, title: string) => IamMockOrganizationRecord | null
  list: () => IamMockOrganizationRecord[]
}

/** Who belongs where. */
export interface DirectoryMemberships {
  /** A persona's memberships, its home first. */
  of: (persona: string) => IamMockMembershipRecord[]
  /** An organization's memberships (by record id). */
  in: (organization: string) => IamMockMembershipRecord[]
  get: (persona: string, organization: string) => IamMockMembershipRecord | null
  /** Insert or replace the membership of the record's persona in the record's organization. */
  set: (record: IamMockMembershipRecord) => IamMockMembershipRecord
  remove: (persona: string, organization: string) => boolean
}

/** Registered relying parties. */
export interface DirectoryClients {
  /** Register or update; the secret is kept when none is passed, generated for a new client. */
  register: (id: string, opts: IamMockClientOptions) => IamMockClientRecord
  /** Reserve an id for an organization without provisioning it; false when another one holds it. */
  claim: (id: string, entityId: string, claimant?: string) => boolean
  get: (id: string) => IamMockClientRecord | null
  list: () => IamMockClientRecord[]
  /** Remove a client with its definitions and the grants made for it. */
  remove: (id: string) => boolean
}

/** Permission definitions per client. */
export interface DirectoryDefinitions {
  /** Upsert a definition, merging the flags passed into the stored ones; answers the name. */
  define: (clientId: string, resource: string, args?: IamPermissionArgs) => IamPermissionDefinition
  get: (clientId: string, name: string) => IamPermissionDefinition | null
  list: (clientId: string) => IamPermissionDefinition[]
  remove: (clientId: string, name: string) => boolean
}

/** What a grant listing is narrowed to. */
export interface DirectoryGrantFilter {
  persona?: string
  /** Grants of this client and grants for every client. */
  clientId?: string
}

/** Direct grants. */
export interface DirectoryGrants {
  list: (filter?: DirectoryGrantFilter) => IamMockGrantRecord[]
  /** Add a grant; one of the same persona, client, permission and binding absorbs it (resources unioned). */
  add: (record: IamMockGrantRecord) => IamMockGrantRecord
  /** Remove the grants matching; answers what was removed. */
  remove: (match: (record: IamMockGrantRecord) => boolean) => IamMockGrantRecord[]
  /** Replace one stored grant by another (a narrowed resource list). */
  replace: (previous: IamMockGrantRecord, next: IamMockGrantRecord | null) => void
}

/** Everything the mock knows, as records: the single source of truth of every view. */
export interface IamMockDirectory {
  personas: DirectoryPersonas
  organizations: DirectoryOrganizations
  memberships: DirectoryMemberships
  clients: DirectoryClients
  definitions: DirectoryDefinitions
  grants: DirectoryGrants
  snapshot: () => IamMockDirectoryState
}

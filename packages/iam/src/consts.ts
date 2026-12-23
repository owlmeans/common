import { EmailSchema, ProfileIdSchema, TitleSchema } from './consts.local.js'
import type { IamRuntimeAck, IamRuntimeGrantQuery, IamRuntimeMemberInvite, IamRuntimeMemberParams, IamRuntimeOrganizationCreate, IamRuntimeOrganizationParams, IamRuntimeOrganizationUpdate } from './runtime/types.js'
import type { JSONSchemaType } from 'ajv'
import { EntitySlugValueSchema } from '@owlmeans/auth'

export const DEFAULT_ALIAS = 'iam-service'

export const IAM_MODE_KEYCLOAK = 'keycloak'
export const IAM_MODE_INTEGRATED = 'integrated'

/**
 * Gate-param syntax: `<permission>[@<selector>]`.
 *
 * The `@` belongs to the GATE and to nothing else. It says where a resource id is read from at
 * request time; it is never part of a permission's stored NAME. A definition or a grant whose name
 * carries one is a key nothing ever looks up, so every grant against it is a silent no-op.
 */
export const RESOURCE_PARAM_SEPARATOR = '@'

/**
 * Separates an explicit source from its path: `@body:order.id`.
 *
 * Deliberately `:` rather than a dot. Under a dotted-only form the meaning of a selector changes the
 * moment a route gains a param named like a source keyword — `/report/:query` with `@query.id` flips
 * from "the route param literally named `query.id`" to "the query string's `id`", redirecting an
 * authorization lookup from a router-matched value to attacker-supplied input, caused by an
 * unrelated route rename. `:` is decidable in one character, and no gate-param string written before
 * this existed can contain one.
 */
export const RESOURCE_SOURCE_SEPARATOR = ':'

/** Separates path segments inside a qualified selector: `@body:order.id`. */
export const RESOURCE_PATH_SEPARATOR = '.'

/** Where a qualified selector may read a resource id from. */
export enum GateParamSource {
  Params = 'params',
  Query = 'query',
  Body = 'body',
  Headers = 'headers',
  Auth = 'auth'
}

/**
 * What the bare form (`@enquiryId`) searches, in order.
 *
 * Params first, then query. The query fallback is legacy and deliberately kept: removing it would
 * silently deny already-deployed applications whose selector happens to name a query key, and a
 * silent denial inside a customer's running app is the worst available outcome.
 */
export const DEFAULT_GATE_PARAM_SOURCES: GateParamSource[] = [
  GateParamSource.Params, GateParamSource.Query
]

/** Why a gate param is structurally wrong — a misconfiguration, not a failed authorization. */
export enum GateParamErrorCode {
  UnknownSource = 'gate-param:unknown-source',
  EmptySelector = 'gate-param:empty-selector',
  EmptySegment = 'gate-param:empty-segment',
  /** Named a request key the entrypoint's filter does not declare — AJV strips it before the gate. */
  UnreachableKey = 'gate-param:unreachable-key',
  /** Named a route param the entrypoint's own path does not carry. */
  UnknownRouteParam = 'gate-param:unknown-route-param'
}

/** Why a selector produced no resource id. */
export enum GateResolutionFailure {
  /** The source exists, the path does not. */
  NotProvided = 'not-provided',
  /** The request carries no such source at all. */
  SourceMissing = 'source-missing',
  /** Resolved to an object or a multi-element array — refused rather than stringified. */
  NotScalar = 'not-scalar',
  /** The selector itself did not parse. */
  Malformed = 'malformed'
}

/**
 * Which FORM of a grant an operation addresses.
 *
 * A resource-scoped permission is grantable two ways, under one name: `Blanket` (a PermissionSet
 * carrying no `resources`, which `hasPermission` reads as covering every id) and `Resources` (an
 * explicit id list). They are stored separately and must be revoked separately, or a UI offering
 * both controls would have one silently wipe the other.
 *
 * Every subject, person or group, also has ONE blanket value of its own per binding: `true` grants,
 * `false` RESTRICTS (it cuts what the subject would inherit from a default class, a group or a
 * bundle), absent inherits. A `Blanket` or `All` revoke of a declared definition writes the
 * restriction; `Inherit` takes the subject's own value back.
 */
export enum IamGrantMode {
  Blanket = 'blanket',
  Resources = 'resources',
  /** Revoke-only: every form. Illegal on a grant. */
  All = 'all',
  /**
   * Revoke-only: drop the subject's OWN blanket value in the binding — a grant or a restriction —
   * so it holds exactly what it inherits. Resource-scoped sets are untouched. Illegal on a grant.
   */
  Inherit = 'inherit'
}

/** What to do about grants that still reference a definition being removed. */
export enum IamRemovalPolicy {
  /** Strip the permission from every subject of the entity, then drop the definition. */
  Cascade = 'cascade',
  /** Refuse while any subject still holds it; the holders travel in the error. */
  Refuse = 'refuse'
}

/**
 * The grouping tiers a permission definition may be tagged with.
 *
 * A tag decides NOTHING at request time — `hasPermission` and every gate treat a permission name as
 * one opaque string — and only groups the permission in an administrator's screen. `guest` is
 * deliberately absent: a public surface declares no permissions, and adding an area later would
 * re-classify names already tagged.
 */
export const IAM_AREAS = ['user', 'operator', 'admin'] as const

/** Separates the resource from the action in a permission name. TWO hyphens, never one. */
export const PERMISSION_ACTION_SEPARATOR = '--'

/**
 * Who holds a permission without an explicit grant — a property of the DEFINITION, evaluated when
 * claims are built and never written onto a profile.
 *
 * `User` is every signed-in subject of the client (an unbound, unmanaged `user`-area definition
 * only); `Member` and `Owner` are every member / owner of the organization the subject acts in, so
 * they require an `entityScoped` definition. A class default is a BLANKET set: `Owner` on a
 * resource-scoped definition is its all-records form.
 */
export enum IamDefaultClass {
  None = 'none',
  User = 'user',
  Member = 'member',
  Owner = 'owner'
}

/** Why a subject holds a grant, as a listing reports it. */
export enum IamGrantOrigin {
  /** Written on the subject's own row. */
  Direct = 'direct',
  /** The definition's `defaultClass` covers the subject. */
  Default = 'default',
  /** Held by a group the subject is a member of — `IamGrant.through` names it. */
  Group = 'group',
  /** A group's own listing only: the names its bundles select; its own grants are `Direct`. */
  Bundle = 'bundle'
}

/**
 * The managed group `syncStaff` keeps in a client's owning organization: the owner's own staff,
 * admitted to the client with the bundles the sync hands it. Its key, membership, bundles and
 * existence are the synchronization's alone; its grants and restrictions are the operator's and
 * survive every sync.
 */
export const IAM_MEMBERS_GROUP = 'members'

/**
 * The `profileId` of a credential that proves an e-mail address and identifies nobody yet: what the
 * end-user sign-in hands the provider's finalizer, which then resolves the account itself. It carries
 * no `entitySlug` — a proof bound to an organization is something else.
 */
export const IAM_EMAIL_PROOF = 'proof:email'

/**
 * The guard of the runtime IAM API (`makeIamRuntimeProtocols`). The serving process registers it: it
 * admits a bearer access token the provider itself issued, and takes the client and the account from
 * that token, never from the request.
 */
export const IAM_RUNTIME_GUARD = 'iam-runtime-guard'

/** Where the runtime IAM API mounts under its service unless the declaration names another path. */
export const IAM_RUNTIME_PATH = '/runtime'

/**
 * The runtime API's leaf paths under its base. One table so the declarations and a fetch-only client
 * (a target's server, which binds no entrypoint of the provider's tree) cannot disagree on a segment.
 */
export const IAM_RUNTIME_SECURITY_ROUTES = {
  accountSecurity: '/account/security',
  accountSecurityLaunch: '/account/security/launch',
} as const

export const IAM_RUNTIME_ROUTES = {
  organizations: '/organizations',
  organization: '/organizations/:entitySlug',
  members: '/organizations/:entitySlug/members',
  member: '/organizations/:entitySlug/members/:profileId',
  memberRemove: '/organizations/:entitySlug/members/:profileId/remove',
  permissions: '/organizations/:entitySlug/permissions',
  grants: '/organizations/:entitySlug/grants',
  grantsRevoke: '/organizations/:entitySlug/grants/revoke',
} as const

/**
 * The runtime IAM API's leaf paths for the app owner's administration, under the same base as
 * {@link IAM_RUNTIME_ROUTES}. The provider declares them beside that frozen tree, never inside it; a
 * static segment, so `/organizations/all` never reads as the organization slugged `all`.
 */
export const IAM_RUNTIME_ADMIN_ROUTES = {
  /** Every organization of the calling app — its owner's alone. */
  organizationsAll: '/organizations/all',
  /**
   * One organization of the calling app with the frozen key its own people's requests carry
   * (`IamRuntimeOrganizationEntity`): answered for a member of it, or for the app's owner (the
   * marker, unbound); anyone else — and an organization that is not the app's — reads the
   * organization refusal alike.
   */
  organizationEntity: '/organizations/:entitySlug/entity',
} as const

/**
 * `AuthForbidden` reason: a runtime admin route needs the app owner's marker permission. The same
 * reason the IAM gate refuses a permission with, so a provider's marshalled refusal and a bare 403
 * read alike.
 */
export const ADMIN_REFUSAL = 'permission'

export const IamRuntimeOrganizationCreateSchema: JSONSchemaType<IamRuntimeOrganizationCreate> = {
  type: 'object',
  properties: { title: { ...TitleSchema, nullable: true } },
  required: [],
  additionalProperties: false,
}

export const IamRuntimeOrganizationUpdateSchema: JSONSchemaType<IamRuntimeOrganizationUpdate> = {
  type: 'object',
  properties: { title: { ...TitleSchema } },
  required: ['title'],
  additionalProperties: false,
}

export const IamRuntimeOrganizationParamsSchema: JSONSchemaType<IamRuntimeOrganizationParams> = {
  type: 'object',
  properties: { entitySlug: { ...EntitySlugValueSchema } },
  required: ['entitySlug'],
  additionalProperties: false,
}

export const IamRuntimeMemberInviteSchema: JSONSchemaType<IamRuntimeMemberInvite> = {
  type: 'object',
  properties: {
    email: { ...EmailSchema },
    name: { ...TitleSchema, nullable: true },
    owner: { type: 'boolean', nullable: true },
  },
  required: ['email'],
  additionalProperties: false,
}

export const IamRuntimeMemberParamsSchema: JSONSchemaType<IamRuntimeMemberParams> = {
  type: 'object',
  properties: {
    entitySlug: { ...EntitySlugValueSchema },
    profileId: { ...ProfileIdSchema },
  },
  required: ['entitySlug', 'profileId'],
  additionalProperties: false,
}

export const IamRuntimeGrantQuerySchema: JSONSchemaType<IamRuntimeGrantQuery> = {
  type: 'object',
  properties: { profileId: { ...ProfileIdSchema, nullable: true } },
  required: [],
  additionalProperties: false,
}

export const IamRuntimeAckSchema: JSONSchemaType<IamRuntimeAck> = {
  type: 'object',
  properties: { ok: { type: 'boolean' } },
  required: ['ok'],
  additionalProperties: false,
}

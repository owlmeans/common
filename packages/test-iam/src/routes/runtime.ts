import { AuthForbidden, AuthorizationError } from '@owlmeans/auth'
import { isResilientError } from '@owlmeans/error'
import type { ResilientError } from '@owlmeans/error'
import {
  hasPermission, IAM_RUNTIME_PATH, IAM_RUNTIME_ROUTES, IamOrganizationError,
  IamPermissionError, IamRuntimeGrantQuerySchema, IamRuntimeGrantRequestSchema, IamRuntimeMemberInviteSchema,
  IamRuntimeMemberParamsSchema, IamRuntimeMemberUpdateSchema, IamRuntimeOrganizationCreateSchema,
  IamRuntimeOrganizationParamsSchema, IamRuntimeOrganizationUpdateSchema,
} from '@owlmeans/iam'
import type {
  IamGrant, IamMember, IamPermissionDefinition, IamRuntimeGrant, IamRuntimeGrantQuery, IamRuntimeGrantRequest,
  IamRuntimeMember, IamRuntimeMemberInvite, IamRuntimeMemberParams, IamRuntimeMemberUpdate, IamRuntimeOrganization,
  IamRuntimeOrganizationCreate, IamRuntimeOrganizationParams, IamRuntimeOrganizationUpdate, IamRuntimePermission,
} from '@owlmeans/iam'
import { ORGANIZATION_OWNER_REFUSAL, ORGANIZATION_REFUSAL } from '@owlmeans/oidc'
import type { OidcOrganizationClaim } from '@owlmeans/oidc'
import { httpErrorHelper } from '@owlmeans/server-api/utils'
import Ajv from 'ajv'
import type { Schema } from 'ajv'
import formatsPlugin from 'ajv-formats'
import type { FastifyReply, FastifyRequest } from 'fastify'
import { ADMIN_REFUSAL, RUNTIME_ORGANIZATIONS_ALL, RUNTIME_REFUSALS } from '../consts.local.js'
import { IamMockPayloadError, IamMockRefusal } from '../errors.js'
import { requestUtils } from '../utils/request.js'
import type { IamMockRouteDeps, RuntimeRoutes, RuntimeScope } from './types.js'

/**
 * The runtime IAM API a target's server calls with the access token of its signed-in person. It
 * accepts only the provider's own access tokens and acts through the mock's `IamService`, with the
 * rules of the platform's handlers: members read, owners change, tenancy gates the mutations.
 */
export const makeRuntimeRoutes = (deps: IamMockRouteDeps): RuntimeRoutes => {
  // The production validator's options: unknown fields dropped, types coerced, every error at once.
  const ajv = new Ajv({ removeAdditional: true, useDefaults: true, coerceTypes: true, allErrors: true, strict: false })
  formatsPlugin(ajv)

  const validatorOf = <T>(schema: Schema) => {
    const validate = ajv.compile<T>(schema)

    return (value: unknown, where: string): T => {
      const data: unknown = structuredClone(value ?? {})
      if (validate(data)) {
        return data
      }

      throw new IamMockPayloadError(`${where}:${ajv.errorsText(validate.errors)}`)
    }
  }

  const orgParams = validatorOf<IamRuntimeOrganizationParams>(IamRuntimeOrganizationParamsSchema)
  const memberParams = validatorOf<IamRuntimeMemberParams>(IamRuntimeMemberParamsSchema)
  const createBody = validatorOf<IamRuntimeOrganizationCreate>(IamRuntimeOrganizationCreateSchema)
  const updateBody = validatorOf<IamRuntimeOrganizationUpdate>(IamRuntimeOrganizationUpdateSchema)
  const inviteBody = validatorOf<IamRuntimeMemberInvite>(IamRuntimeMemberInviteSchema)
  const memberBody = validatorOf<IamRuntimeMemberUpdate>(IamRuntimeMemberUpdateSchema)
  const grantBody = validatorOf<IamRuntimeGrantRequest>(IamRuntimeGrantRequestSchema)
  const grantQuery = validatorOf<IamRuntimeGrantQuery>(IamRuntimeGrantQuerySchema)

  const scopeOf = async (req: FastifyRequest): Promise<RuntimeScope> => {
    const token = requestUtils.bearerOf(req.headers)
    const access = token != null ? await deps.provider().AccessToken.find(token) : undefined
    const clientId = access?.clientId
    const accountId = access?.accountId
    if (typeof clientId !== 'string' || clientId === '' || typeof accountId !== 'string' || accountId === '') {
      throw new AuthorizationError('iam-runtime')
    }
    const subject = deps.subjects.resolve(clientId, accountId)
    const client = deps.directory.clients.get(clientId)
    if (subject == null || client == null) {
      throw new AuthorizationError('iam-runtime')
    }

    return { clientId, accountId, profileId: subject.profileId, subject, client, owner: client.entityId }
  }

  const membershipOf = async (scope: RuntimeScope, entitySlug: string): Promise<{ members: IamMember[], me: IamMember }> => {
    let members: IamMember[]
    try {
      members = await deps.iam.organizations.members(scope.owner, scope.clientId, entitySlug)
    } catch (error) {
      if (isResilientError(error) && error.type === IamOrganizationError.typeName) {
        throw new AuthForbidden(ORGANIZATION_REFUSAL)
      }
      throw error
    }
    const me = members.find(member => member.profileId === scope.profileId)
    if (me == null) {
      throw new AuthForbidden(ORGANIZATION_REFUSAL)
    }

    return { members, me }
  }

  const ownershipOf = async (scope: RuntimeScope, entitySlug: string): Promise<{ members: IamMember[], me: IamMember }> => {
    const membership = await membershipOf(scope, entitySlug)
    if (!membership.me.owner) {
      throw new AuthForbidden(ORGANIZATION_OWNER_REFUSAL)
    }

    return membership
  }

  const requireTenancy = (scope: RuntimeScope): void => {
    if (!deps.subjects.isTenanted(scope.client)) {
      throw new IamOrganizationError(`untenanted:${scope.clientId}`)
    }
  }

  const opens = (scope: RuntimeScope, area?: string): boolean =>
    (area === 'user' && scope.client.config?.users === true) || (area === 'operator' && scope.client.config?.operators === true)

  const isGrantable = (scope: RuntimeScope, definition: IamPermissionDefinition): boolean =>
    definition.entityScoped === true && definition.managed !== true && opens(scope, definition.area)

  const grantableOf = async (scope: RuntimeScope, permission: string): Promise<void> => {
    const definition = (await deps.iam.listPermissions(scope.owner, scope.clientId)).find(item => item.name === permission)
    if (definition == null || !isGrantable(scope, definition)) {
      throw new IamPermissionError(`runtime:not-grantable:${permission}`)
    }
  }

  const organizationOf = (claim: OidcOrganizationClaim): IamRuntimeOrganization => deps.subjects.membershipOf(claim)

  const memberOf = (member: IamMember): IamRuntimeMember => ({
    profileId: member.profileId,
    ...(member.email != null ? { email: member.email } : {}),
    ...(member.name != null ? { name: member.name } : {}),
    owner: member.owner,
    groups: [...member.groups],
    ...(member.managed === true ? { managed: true } : {}),
  })

  const permissionOf = (definition: IamPermissionDefinition): IamRuntimePermission => ({
    name: definition.name,
    ...(definition.title != null ? { title: definition.title } : {}),
    ...(definition.area != null ? { area: definition.area } : {}),
    ...(definition.resourceScoped != null ? { resourceScoped: definition.resourceScoped } : {}),
    ...(definition.managed != null ? { managed: definition.managed } : {}),
    ...(definition.defaultClass != null ? { defaultClass: definition.defaultClass } : {}),
  })

  const grantOf = (grant: IamGrant): IamRuntimeGrant => ({
    profileId: grant.profileId!,
    permission: grant.permission,
    ...(grant.resources != null ? { resources: [...grant.resources] } : {}),
    ...(grant.mode != null ? { mode: grant.mode } : {}),
    ...(grant.origin != null ? { origin: grant.origin } : {}),
    ...(grant.through != null ? { through: grant.through.key } : {}),
  })

  /** One handler: scope, work, and every failure answered the way the platform's server answers it. */
  const handle = <R>(route: string, work: (req: FastifyRequest, scope: RuntimeScope) => Promise<R>) =>
    async (req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
      try {
        const scope = await scopeOf(req)
        deps.events.record({ kind: 'runtime', persona: scope.accountId, clientId: scope.clientId, detail: `${req.method} ${route}` })
        try {
          return reply.code(200).send(await work(req, scope))
        } catch (error) {
          throw isResilientError(error) && RUNTIME_REFUSALS.has(error.type) ? new IamMockRefusal(error as ResilientError) : error
        }
      } catch (error) {
        httpErrorHelper.handleError(error instanceof Error ? error : new Error(String(error)), reply, 'production')

        return reply
      }
    }

  const R = IAM_RUNTIME_ROUTES

  const register: RuntimeRoutes['register'] = server => {
    server.register(async api => {
      api.get(R.organizations, handle(R.organizations, async (_req, scope) =>
        ({ items: scope.subject.organizations.map(organizationOf) })))

      api.get(RUNTIME_ORGANIZATIONS_ALL, handle(RUNTIME_ORGANIZATIONS_ALL, async (_req, scope) => {
        requireTenancy(scope)
        if (!hasPermission({ scopes: [], permissions: scope.subject.permissions }, deps.adminPermission, { scope: scope.clientId })) {
          throw new AuthForbidden(ADMIN_REFUSAL)
        }
        const own = new Map(scope.subject.organizations.map(claim => [claim.entitySlug, claim]))
        const listed = await deps.iam.organizations.list(scope.owner, scope.clientId)

        return {
          items: listed.map(organization => {
            const mine = own.get(organization.entitySlug)

            return {
              entitySlug: organization.entitySlug,
              ...(organization.title != null ? { title: organization.title } : {}),
              owner: mine?.owner ?? false,
              ...(mine != null ? { groups: [...mine.groups ?? []] } : {}),
              ...(mine?.home === true ? { home: true } : {}),
            } satisfies IamRuntimeOrganization
          }),
        }
      }))

      api.post(R.organizations, handle(R.organizations, async (req, scope) => {
        const body = createBody(req.body, 'body')
        requireTenancy(scope)
        const created = await deps.iam.organizations.create(scope.owner, scope.clientId, {
          ...(body.title != null ? { title: body.title } : {}), profileId: scope.profileId,
        })

        return {
          entitySlug: created.entitySlug, ...(created.title != null ? { title: created.title } : {}), owner: true, groups: [],
        } satisfies IamRuntimeOrganization
      }))

      api.post(R.organization, handle(R.organization, async (req, scope) => {
        const { entitySlug } = orgParams(req.params, 'params')
        const body = updateBody(req.body, 'body')
        requireTenancy(scope)
        const { me } = await ownershipOf(scope, entitySlug)
        const updated = await deps.iam.organizations.update(scope.owner, scope.clientId, entitySlug, {
          title: body.title, actor: scope.accountId,
        })

        return {
          entitySlug: updated.entitySlug, ...(updated.title != null ? { title: updated.title } : {}),
          owner: true, groups: [...me.groups],
        } satisfies IamRuntimeOrganization
      }))

      api.get(R.members, handle(R.members, async (req, scope) => {
        const { entitySlug } = orgParams(req.params, 'params')

        return { items: (await membershipOf(scope, entitySlug)).members.map(memberOf) }
      }))

      api.post(R.members, handle(R.members, async (req, scope) => {
        const { entitySlug } = orgParams(req.params, 'params')
        const body = inviteBody(req.body, 'body')
        requireTenancy(scope)
        await ownershipOf(scope, entitySlug)

        return memberOf(await deps.iam.organizations.addMember(scope.owner, scope.clientId, entitySlug, {
          email: body.email, ...(body.name != null ? { name: body.name } : {}), ...(body.owner != null ? { owner: body.owner } : {}),
        }))
      }))

      api.post(R.member, handle(R.member, async (req, scope) => {
        const { entitySlug, profileId } = memberParams(req.params, 'params')
        const body = memberBody(req.body, 'body')
        requireTenancy(scope)
        await ownershipOf(scope, entitySlug)

        return memberOf(await deps.iam.organizations.updateMember(scope.owner, scope.clientId, entitySlug, profileId, {
          ...(body.owner != null ? { owner: body.owner } : {}), ...(body.groups != null ? { groups: body.groups } : {}),
        }))
      }))

      api.post(R.memberRemove, handle(R.memberRemove, async (req, scope) => {
        const { entitySlug, profileId } = memberParams(req.params, 'params')
        requireTenancy(scope)
        const { me } = await membershipOf(scope, entitySlug)
        if (profileId !== me.profileId && !me.owner) {
          throw new AuthForbidden(ORGANIZATION_OWNER_REFUSAL)
        }
        await deps.iam.organizations.removeMember(scope.owner, scope.clientId, entitySlug, profileId)

        return { ok: true }
      }))

      api.get(R.permissions, handle(R.permissions, async (req, scope) => {
        const { entitySlug } = orgParams(req.params, 'params')
        await membershipOf(scope, entitySlug)
        const definitions = await deps.iam.listPermissions(scope.owner, scope.clientId, { entityScoped: true, managed: false })

        return { items: definitions.filter(definition => isGrantable(scope, definition)).map(permissionOf) }
      }))

      api.get(R.grants, handle(R.grants, async (req, scope) => {
        const { entitySlug } = orgParams(req.params, 'params')
        const { profileId: wanted } = grantQuery(req.query, 'query')
        const { members } = await ownershipOf(scope, entitySlug)
        const ids = new Set(members.map(member => member.profileId).filter(id => wanted == null || id === wanted))
        if (ids.size < 1) {
          return { items: [] }
        }
        const held = await deps.iam.listGrants(scope.owner, scope.clientId, wanted ?? undefined)

        return {
          items: held
            .filter(grant => grant.profileId != null && ids.has(grant.profileId) && grant.entitySlug === entitySlug)
            .map(grantOf),
        }
      }))

      api.post(R.grants, handle(R.grants, async (req, scope) => {
        const { entitySlug } = orgParams(req.params, 'params')
        const body = grantBody(req.body, 'body')
        requireTenancy(scope)
        await ownershipOf(scope, entitySlug)
        await grantableOf(scope, body.permission)

        return grantOf(await deps.iam.grantPermission(scope.owner, scope.clientId, body.profileId, body.permission, {
          ...(body.resources != null ? { resources: body.resources } : {}),
          ...(body.mode != null ? { mode: body.mode } : {}),
          entitySlug,
        }))
      }))

      api.post(R.grantsRevoke, handle(R.grantsRevoke, async (req, scope) => {
        const { entitySlug } = orgParams(req.params, 'params')
        const body = grantBody(req.body, 'body')
        requireTenancy(scope)
        await ownershipOf(scope, entitySlug)
        await grantableOf(scope, body.permission)
        await deps.iam.revokePermission(scope.owner, scope.clientId, body.profileId, body.permission, {
          ...(body.resources != null ? { resources: body.resources } : {}),
          ...(body.mode != null ? { mode: body.mode } : {}),
          entitySlug,
        })

        return { ok: true }
      }))
    }, { prefix: IAM_RUNTIME_PATH })
  }

  return { register }
}

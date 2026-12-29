import type { StackCatalogue } from '../stack/catalogue/types.js'
import { AgentSteerArgsSchema, AgentStopArgsSchema, WorkcardBatchStartArgsSchema } from '../batch/schemas.js'
import type { AgentSteerArgs, AgentSteerResult, AgentStopArgs, WorkcardBatchStartArgs, WorkcardBatchView } from '../batch/types.js'
import { contract, openProtocol, protocol, typed } from '@owlmeans/entrypoint'
import { route, RouteMethod } from '@owlmeans/route'
import { makeUploadProtocols } from '@owlmeans/upload'
import { MATERIALS_LIMITS } from '../materials/consts.js'
import { connect, ConnectPaidGate } from './consts.js'
import {
  ConnectAccessTokenParamsSchema, ConnectIntentPickupBodySchema, ConnectLlmBodySchema, ConnectPrivacyWithdrawBodySchema,
  ConnectProjectLlmBodySchema, ConnectAttachBodySchema, ConnectBrandingCreditBodySchema, ConnectCallCollectParamsSchema, ConnectConfigSaveBodySchema, ConnectCallCollectQuerySchema, ConnectConfirmBodySchema, ConnectConfirmImplementationBodySchema, ConnectConvertCreateBodySchema,
  ConnectConvertProceedBodySchema, ConnectConvertStartBodySchema, ConnectCreateBodySchema,
  ConnectFileMetaQuerySchema, ConnectFileQuerySchema, ConnectFileSaveBodySchema,
  ConnectFileOperationParamsSchema, ConnectFileOperationQuerySchema,
  ConnectInquiryParamsSchema, ConnectKitApplyBodySchema,
  ConnectModifyBodySchema, ConnectRenameBodySchema, ConnectOpParamsSchema, ConnectOpResultSchema,
  ConnectPipelineParamsSchema, ConnectPipelineResumeBodySchema, ConnectProjectBrandingSaveSchema,
  ConnectProjectIdSchema, ConnectSessionOpenSchema, ConnectSessionParamsSchema, ConnectPullQuerySchema,
  ConnectOrganizationBrandingSaveSchema, ConnectScopeQuerySchema, ConnectStoryParamsSchema, InquiryAnswerSchema,
  ConnectGitCommitBodySchema, ConnectGitRevertBodySchema, ConnectGithubBranchQuerySchema, ConnectGithubLinkBodySchema,
  ConnectGithubPublishBodySchema, ConnectGithubRepoQuerySchema, ConnectProductionDomainBodySchema,
  ConnectProductionRedirectsBodySchema, ConnectIamGroupParamsSchema, ConnectIamMemberParamsSchema,
  ConnectIamOrganizationParamsSchema, ConnectIamUserParamsSchema, ConnectActivityQuerySchema, ConnectFeedQuerySchema,
  ConnectCreateWithMaterialsBodySchema, ConnectMaterialQuerySchema, ConnectMaterialsDraftBodySchema,
  ConnectBatchOpenBodySchema, ConnectCardReferencesBodySchema, ConnectRequestWithMaterialsBodySchema,
  ConnectSteerWithMaterialsBodySchema,
  ConnectAppParamsSchema, ConnectAppRestartBodySchema, ConnectAppAddBodySchema, ConnectAreaAddBodySchema, ConnectAreaBindBodySchema,
  ConnectCardParamsSchema, ConnectCardsDevelopOnlyBodySchema, ConnectCardsRepairBodySchema, ConnectCardsRerunBodySchema, ConnectCardsRunAllBodySchema,
  ConnectCardsTogetherBodySchema,
  ConnectCreateWithChoiceBodySchema, ConnectConvertCreateWithChoiceBodySchema, ConnectStructureSubmitBodySchema,
  ConnectStructureAcceptBodySchema, ConnectProposalParamsSchema, ConnectProposalsAcceptBodySchema,
  ConnectRecordParamsSchema, ConnectRecordSaveBodySchema, ConnectRecordsQuerySchema,
} from './schemas.js'
import type {
  ConnectCardFlow, ConnectCardParams, ConnectCardStatus, ConnectCardsDevelopOnlyBody, ConnectCardsDevelopOnlyView, ConnectCardsPlanView,
  ConnectCardsRepairBody, ConnectCardsRepairView,
  ConnectCardsRerunBody, ConnectCardsRerunView, ConnectCardsRunAllBody, ConnectCardsTogetherBody,
  ConnectCardsTogetherView, ConnectRequestView,
  ConnectProposalParams, ConnectProposalResult, ConnectProposalsAcceptBody, ConnectProposalsView,
} from './cards/types.js'
import type {
  ConnectAppAddBody, ConnectAppParams, ConnectAppRestartBody, ConnectAppsChangeView, ConnectAppsView, ConnectAreaAddBody,
  ConnectAreaBindBody,
} from './apps/types.js'
import type {
  ConnectAccessTokenList, ConnectAccessTokenParams, ConnectAccessTokenRevoked, ConnectBrandingBackfill, ConnectIntentPickup,
  ConnectIntentPickupBody, ConnectOrganizationBranding, ConnectOrganizationBrandingSave, ConnectPrivacyChoices,
  ConnectPrivacyWithdrawBody,
} from './account/types.js'
import type { ConnectBrandingCreditBody, ConnectProjectBranding, ConnectProjectBrandingSave } from './branding/types.js'
import type { ConnectCallCollectParams, ConnectCallCollectQuery, ConnectCallResult } from './call/types.js'
import type { ConnectConfigSaveBody, ConnectProjectConfig, ConnectScopeQuery } from './config/types.js'
import type {
  ConnectConvertCreateBody, ConnectConvertCreateWithChoiceBody, ConnectConvertProceedBody, ConnectConvertStartBody,
  ConversionStatusView, ConvertCheck,
} from './conversion/types.js'
import type { ConnectEntrypointOptions, ConnectGateRef } from './entrypoints/types.js'
import type {
  ConnectFileContent, ConnectFileMetaQuery, ConnectFileOperation, ConnectFileOperationParams, ConnectFileOperationQuery,
  ConnectFileQuery, ConnectFileSaveBody, ConnectFileWritten,
} from './files/types.js'
import type {
  ConnectGitCommit, ConnectGitCommitBody, ConnectGitCommitResult, ConnectGitRevertBody, ConnectGitRevertResult,
  ConnectGitState, ConnectGitStatus, ConnectGitSyncResult, ConnectGithubAuthorize, ConnectGithubBranchList,
  ConnectGithubBranchQuery, ConnectGithubConnection, ConnectGithubDisconnected, ConnectGithubLinkBody, ConnectGithubLinked,
  ConnectGithubPublishBody, ConnectGithubRepoList, ConnectGithubRepoQuery,
} from './git/types.js'
import type { ConnectKitApplyBody, ConnectKitApplyResult, ConnectKitDescribe } from './kit/types.js'
import type {
  ConnectBatchOpenBody, ConnectCardMaterials, ConnectCardReferencesBody, ConnectCreateWithMaterialsBody,
  ConnectMaterialCatalogue, ConnectMaterialQuery, ConnectMaterialsDraftBody, ConnectMaterialsState, ConnectMaterialText,
  ConnectRequestWithMaterialsBody, ConnectSteerWithMaterialsBody,
} from './materials/types.js'
import type { MaterialsBatchView } from '../materials/types.js'
import type { ConnectActivityQuery, ConnectFeedPage, ConnectFeedQuery, ConnectFileChanges } from './feed/types.js'
import type { ConnectInquiryAnswerBody, ConnectOpResult } from './ops/types.js'
import type { ConnectPipelineParams, ConnectPipelineResumeBody, ConnectPipelineState } from './pipeline/types.js'
import type {
  ConnectAgentLock, ConnectAttachBody, ConnectConfirmBody, ConnectConfirmImplementationBody, ConnectCreateBody, ConnectModifyBody, ConnectRenameBody,
  ConnectProjectStatus, ConnectProjectSummary, ConnectStoryStatus, ConnectCreateWithChoiceBody, ConnectProjectStructure,
  ConnectStructureSubmitBody,
  ConnectStructureAcceptBody,
} from './project/types.js'
import type {
  ConnectProductionAuth, ConnectProductionDomain, ConnectProductionDomainBody, ConnectProductionRedirects,
  ConnectProductionRedirectsBody, ConnectProductionStatus,
} from './production/types.js'
import type { ConnectPullQuery, ConnectSessionOpen, ConnectSessionParams } from './session/types.js'
import type { ConnectLlmBody, ConnectProfileSettingsView, ConnectProjectLlmBody, ConnectProjectSettings } from './settings/types.js'
import type {
  ConnectRecordParams, ConnectRecordRemoved, ConnectRecordSaveBody, ConnectRecordSaved, ConnectRecordsQuery, ConnectRecordsView, ConnectRecordView,
} from './records/types.js'
import type { ConnectSlotView } from './slot/types.js'
import type { ConnectClientView } from './client/types.js'
import type {
  ConnectIamGroupParams, ConnectIamMemberParams, ConnectIamOrganizationParams, ConnectIamUserParams,
} from './iam/types.js'
import {
  IamAssignGrantSchema, IamDefinitionUpdateSchema, IamGrantsQuerySchema, IamGroupCreateSchema, IamGroupEditSchema,
  IamGroupMembersChangeSchema, IamOrganizationEditSchema, IamProjectMemberInviteSchema, IamProjectMemberUpdateSchema,
  IamProjectUserInviteSchema, IamProjectUserUpdateSchema, IamRevokeGrantSchema, IamScopedSchema,
} from '../iam-console/schemas.js'
import type {
  IamAssignGrant, IamDefinitionUpdate, IamGrant, IamGrantsQuery, IamGrantsResponse, IamGroup, IamGroupCreate,
  IamGroupEdit, IamGroupMembersChange, IamGroupsResponse, IamMember, IamMembersResponse, IamOrganization,
  IamOrganizationEdit, IamOrganizationsResponse, IamPermissionDefinition, IamPermissionsResponse,
  IamProjectMemberInvite, IamProjectMemberUpdate, IamProjectUserInvite, IamProjectUserUpdate, IamRevokeGrant,
  IamScoped, IamUser, IamUsersResponse,
} from '../iam-console/types.js'

/**
 * Declare the connector's HTTP surface — exactly the routes a connector calls: the session (long
 * poll, no socket), the operation relay, projects (their lifecycle and agent lock included, the
 * agent's stop and steering, and story batches — several stories implemented one after another), a
 * NEW project's files (a create that waits for them, their upload whose session is the project, the
 * drafting asked again, the catalogue and one material's text), the files of a work card, a request or
 * a steering message (a batch opened, uploaded, read; a request and a steering message sent with one),
 * a person's request triaged first, work cards of every type (one card's status, Run together, Run
 * all's proposal and its run, its batch and its references switch), story
 * status, generated files (read, written, deleted, metadata listed), the project's applications (read,
 * and one of the preview's restarted), the preview workload's controls,
 * the organization's workloads, the project's git repository and GitHub connection, its production
 * workload (published, restarted, stopped, its custom domain and standalone sign-in), its generated
 * app's sign-in (end users, permission definitions, grants, organizations and groups), conversion,
 * inquiry answers, pipeline state, the collection of a
 * delegated write answered early, the three feeds a connector reads instead of the browser's
 * sockets (a project's activity, the organization's notices, the preview's file changes — cursor
 * polling, held at most `CONNECT_FEED_WAIT_MAX_SEC`), and the organization's own records under the
 * account base — its branding defaults, the person's inference preference, access tokens (listed and
 * revoked, never minted), marketing consents (read and withdrawn, never granted), the intent pickup
 * and the read-only list of every end user of the organization's apps.
 *
 * One immutable tree, mounted directly by the platform's entrypoint tree. Handlers are bound to these protocols
 * server-side and onto client entrypoints in the SDK — the same declarations both times, which is
 * what makes a path or a schema impossible to get wrong on one side only.
 */
export const connectProtocols = (opts: ConnectEntrypointOptions) => {
  const prefix = opts.path ?? '/connect'
  const ownership = opts.gate != null
    ? { guards: opts.guard, gate: opts.gate }
    : { guards: opts.guard }
  const accountOwnership = opts.accountGate != null
    ? { guards: opts.guard, gate: opts.accountGate }
    : { guards: opts.guard }
  // The payment gate of a route that spends `kind`, as the deployment names it — or none.
  const paidGate = (kind: ConnectPaidGate): { gate: ConnectGateRef } | undefined => {
    const gate = opts.paid?.[kind] ?? (kind === ConnectPaidGate.LocalLlm ? opts.localLlm : undefined)

    return gate != null ? { gate } : undefined
  }
  const paid = paidGate(ConnectPaidGate.LocalLlm)

  const base = openProtocol(route(connect.base, prefix), ownership)
  // The IAM routes' shared request parts: the project, then the subject, organization or group.
  const organization = '/project/:id/iam/organizations/:entitySlug'
  const group = `${organization}/groups/:group`
  const projectParams = { params: typed<{ id: string }>(ConnectProjectIdSchema) }
  const userParams = { params: typed<ConnectIamUserParams>(ConnectIamUserParamsSchema) }
  const organizationParams = { params: typed<ConnectIamOrganizationParams>(ConnectIamOrganizationParamsSchema) }
  const memberParams = { params: typed<ConnectIamMemberParams>(ConnectIamMemberParamsSchema) }
  const groupParams = { params: typed<ConnectIamGroupParams>(ConnectIamGroupParamsSchema) }
  const scopeQuery = { query: typed<ConnectScopeQuery>(ConnectScopeQuerySchema) }
  const scopedBody = { body: typed<IamScoped>(IamScopedSchema) }
  // A root of its own: a child of `base` would resolve the project gate and the account gate under
  // one gate service, and `getGates()` keeps one gate per service.
  const accountBase = openProtocol(route(connect.account.base, `${prefix}/account`), accountOwnership)
  // A NEW project's files: `@owlmeans/upload`'s tree under `base` (its guard and ownership gate
  // inherited) whose session IS the project — `/project/materials/:id`. Its `open` and `abort` are
  // left out: the create with materials opens the session, and a connector seals with what arrived.
  const materialsUpload = makeUploadProtocols({
    alias: connect.project.materials.base,
    parent: base,
    path: '/project/materials',
    sessionParam: 'id',
    maxFileBytes: MATERIALS_LIMITS.fileBytes,
  })
  const materialsBase = materialsUpload.base
  // The files of a card, a request or a steering message: the same upload tree under `base`, whose
  // session IS the batch — `/project/batches/:id`. Its `open` and `abort` are left out: the batch is
  // opened by `project.batches.open` (POST `/project/:id/batches`), and a connector seals with what arrived.
  const batchesUpload = makeUploadProtocols({
    alias: connect.project.batches.base,
    parent: base,
    path: '/project/batches',
    sessionParam: 'id',
    maxFileBytes: MATERIALS_LIMITS.fileBytes,
  })
  const batchesBase = batchesUpload.base

  return {
    base,

    // --- the organization's own records ----------------------------------------------------
    account: {
    base: accountBase,
    blueprints: protocol(
      route(connect.account.blueprints, '/blueprints', { parent: accountBase, method: RouteMethod.GET }),
      contract(typed<StackCatalogue>()),
    ),
    // The organization's branding defaults: read, a patch saved (its name and copyright judged by
    // the content gate), and copied into the projects whose rows are still blank.
    branding: {
      get: protocol(
        route(connect.account.branding.get, '/branding', { parent: accountBase, method: RouteMethod.GET }),
        contract(typed<ConnectOrganizationBranding>()),
      ),
      save: protocol(
        route(connect.account.branding.save, '/branding', { parent: accountBase, method: RouteMethod.POST }),
        contract.request({
          body: typed<ConnectOrganizationBrandingSave>(ConnectOrganizationBrandingSaveSchema),
        }, typed<ConnectOrganizationBranding>()),
      ),
      backfill: protocol(
        route(connect.account.branding.backfill, '/branding/backfill', { parent: accountBase, method: RouteMethod.POST }),
        contract(typed<ConnectBrandingBackfill>()),
      ),
    },
    // The person's inference preference: read free, set under the local-LLM payment gate — its
    // browser twin's — since the one value a write can set that `cloud` is not is the paid one.
    llm: {
      get: protocol(
        route(connect.account.llm.get, '/llm', { parent: accountBase, method: RouteMethod.GET }),
        contract(typed<ConnectProfileSettingsView>()),
      ),
      set: protocol(
        route(connect.account.llm.set, '/llm', { parent: accountBase, method: RouteMethod.POST }),
        contract.request({ body: typed<ConnectLlmBody>(ConnectLlmBodySchema) }, typed<ConnectProfileSettingsView>()),
        paid,
      ),
    },
    // The person's own access tokens: listed and revoked — never minted here. Not under `/tokens`:
    // that mount is the browser's token surface, whose create a connector must never reach.
    tokens: {
      list: protocol(
        route(connect.account.tokens.list, '/access-tokens', { parent: accountBase, method: RouteMethod.GET }),
        contract(typed<ConnectAccessTokenList>()),
      ),
      revoke: protocol(
        route(connect.account.tokens.revoke, '/access-tokens/:id/revoke', { parent: accountBase, method: RouteMethod.POST }),
        contract.request({
          params: typed<ConnectAccessTokenParams>(ConnectAccessTokenParamsSchema),
        }, typed<ConnectAccessTokenRevoked>()),
      ),
    },
    // The person's marketing consents: read, and withdrawn — the body can say nothing but "no".
    privacy: {
      status: protocol(
        route(connect.account.privacy.status, '/privacy', { parent: accountBase, method: RouteMethod.GET }),
        contract(typed<ConnectPrivacyChoices>()),
      ),
      withdraw: protocol(
        route(connect.account.privacy.withdraw, '/privacy/withdraw', { parent: accountBase, method: RouteMethod.POST }),
        contract.request({
          body: typed<ConnectPrivacyWithdrawBody>(ConnectPrivacyWithdrawBodySchema),
        }, typed<ConnectPrivacyChoices>()),
      ),
    },
    // A stashed prompt collected once by its reference — the guest pickup's record and throttle,
    // for a caller who is already signed in.
    intent: {
      pickup: protocol(
        route(connect.account.intent.pickup, '/intent/pickup', { parent: accountBase, method: RouteMethod.POST }),
        contract.request({
          body: typed<ConnectIntentPickupBody>(ConnectIntentPickupBodySchema),
        }, typed<ConnectIntentPickup>()),
      ),
    },
    // Every end user of every app the organization owns — read-only; a person is managed per project.
    iam: {
      users: protocol(
        route(connect.account.iam.users, '/iam/users', { parent: accountBase, method: RouteMethod.GET }),
        contract(typed<IamUsersResponse>()),
      ),
    },
    // The organization's notices by cursor — the browser's notifications socket, polled.
    notifications: protocol(
      route(connect.account.notifications, '/notifications', { parent: accountBase, method: RouteMethod.GET }),
      contract.request({ query: typed<ConnectFeedQuery>(ConnectFeedQuerySchema) }, typed<ConnectFeedPage>()),
    ),
    },

    // --- session ---------------------------------------------------------------------------
    session: {
    open: protocol(
      route(connect.session.open, '/session', { parent: base, method: RouteMethod.POST }),
      contract.request({ body: typed<ConnectSessionOpen>(ConnectSessionOpenSchema) }, typed())
    ),
    openDelegated: protocol(
      route(connect.session.openDelegated, '/session/delegated', {
        parent: base, method: RouteMethod.POST
      }),
      contract.request({ body: typed<ConnectSessionOpen>(ConnectSessionOpenSchema) }, typed()), paid
    ),
    close: protocol(
      route(connect.session.close, '/session/:sessionId/close', {
        parent: base, method: RouteMethod.POST
      }),
      contract.request({ params: typed<ConnectSessionParams>(ConnectSessionParamsSchema) }, typed())
    ),
    },

    // --- operations ------------------------------------------------------------------------
    op: {
    pull: protocol(
      route(connect.op.pull, '/session/:sessionId/ops', {
        parent: base, method: RouteMethod.GET
      }),
      contract.request({ params: typed<ConnectSessionParams>(ConnectSessionParamsSchema), query: typed<ConnectPullQuery>(ConnectPullQuerySchema) }, typed())
    ),
    submit: protocol(
      route(connect.op.submit, '/session/:sessionId/ops/:opId', {
        parent: base, method: RouteMethod.POST
      }),
      contract.request({ params: typed<{ sessionId: string, opId: string }>(ConnectOpParamsSchema), body: typed<ConnectOpResult>(ConnectOpResultSchema) }, typed())
    ),

    },

    // --- project ---------------------------------------------------------------------------
    project: {
    create: protocol(
      route(connect.project.create, '/project', { parent: base, method: RouteMethod.POST }),
      contract.request({ body: typed<ConnectCreateBody>(ConnectCreateBodySchema) }, typed<ConnectProjectStatus>())
    ),
    // The create of a project that waits for its files: the same answer, the announcement beside the
    // prompt. No payment gate on the route, exactly like `create`: the create gate is checked inside.
    createWithMaterials: protocol(
      route(connect.project.createWithMaterials, '/project/with-materials', { parent: base, method: RouteMethod.POST }),
      contract.request({
        body: typed<ConnectCreateWithMaterialsBody>(ConnectCreateWithMaterialsBodySchema),
      }, typed<ConnectProjectStatus>())
    ),
    // The create whose prompt the platform scans for references (links, online research requests) and
    // reads before the drafting: `create`'s own body and answer, a route of its own so the released one
    // keeps its exact behaviour. No payment gate on the route: the create gate is checked inside.
    createWithReferences: protocol(
      route(connect.project.createWithReferences, '/project/with-references', { parent: base, method: RouteMethod.POST }),
      contract.request({ body: typed<ConnectCreateBody>(ConnectCreateBodySchema) }, typed<ConnectProjectStatus>())
    ),
    // The create with the person's choice made before the specification — blueprint, case, category, a
    // bot's platforms, tenancy — and the stop at the structure step; the references read, the files
    // announced when there are any. The same answer; no payment gate on the route: the create gate is checked inside.
    createWithChoice: protocol(
      route(connect.project.createWithChoice, '/project/with-choice', { parent: base, method: RouteMethod.POST }),
      contract.request({ body: typed<ConnectCreateWithChoiceBody>(ConnectCreateWithChoiceBodySchema) }, typed<ConnectProjectStatus>())
    ),
    // The project's structure: read (the structure step's record, the card's after the initialization) and
    // submitted from the structure step. The ownership gate alone: an advice round's gate is the handler's.
    structure: {
      get: protocol(
        route(connect.project.structure.get, '/project/:id/structure', { parent: base, method: RouteMethod.GET }),
        contract.request({ params: typed<{ id: string }>(ConnectProjectIdSchema) }, typed<ConnectProjectStructure>())
      ),
      submit: protocol(
        route(connect.project.structure.submit, '/project/:id/structure', { parent: base, method: RouteMethod.POST }),
        contract.request({
          params: typed<{ id: string }>(ConnectProjectIdSchema),
          body: typed<ConnectStructureSubmitBody>(ConnectStructureSubmitBodySchema),
        }, typed<ConnectProjectStructure>())
      ),
      // The person's decision: the blueprint and case they chose and their agreement to the structure —
      // never an advice round; a creation goes on to the specification. The ownership gate alone.
      accept: protocol(
        route(connect.project.structure.accept, '/project/:id/structure/accept', { parent: base, method: RouteMethod.POST }),
        contract.request({
          params: typed<{ id: string }>(ConnectProjectIdSchema),
          body: typed<ConnectStructureAcceptBody>(ConnectStructureAcceptBodySchema),
        }, typed<ConnectProjectStructure>())
      ),
    },
    // The project's files: the upload (only where a connector reads a disk), the drafting asked again,
    // and the catalogue and one material's text — read on every host. The ownership gate alone.
    materials: {
      base: materialsBase,
      state: materialsUpload.state,
      file: materialsUpload.file,
      remove: materialsUpload.remove,
      seal: materialsUpload.seal,
      draft: protocol(
        route(connect.project.materials.draft, '/:id/draft', { parent: materialsBase, method: RouteMethod.POST }),
        contract.request({
          params: typed<{ id: string }>(ConnectProjectIdSchema),
          body: typed<ConnectMaterialsDraftBody>(ConnectMaterialsDraftBodySchema),
        }, typed<ConnectMaterialsState>())
      ),
      catalogue: protocol(
        route(connect.project.materials.catalogue, '/:id/catalogue', { parent: materialsBase, method: RouteMethod.GET }),
        contract.request({ params: typed<{ id: string }>(ConnectProjectIdSchema) }, typed<ConnectMaterialCatalogue>())
      ),
      read: protocol(
        route(connect.project.materials.read, '/:id/content', { parent: materialsBase, method: RouteMethod.GET }),
        contract.request({
          params: typed<{ id: string }>(ConnectProjectIdSchema),
          query: typed<ConnectMaterialQuery>(ConnectMaterialQuerySchema),
        }, typed<ConnectMaterialText>())
      ),
    },
    // A work card's, a request's or a steering message's files — a batch, analysed only when its owner
    // starts: opened (a card's created or re-opened), uploaded through the tree whose session is the
    // batch, and read. The ownership gate alone: saving or uploading spends nothing.
    batches: {
      base: batchesBase,
      open: protocol(
        route(connect.project.batches.open, '/project/:id/batches', { parent: base, method: RouteMethod.POST }),
        contract.request({
          params: typed<{ id: string }>(ConnectProjectIdSchema),
          body: typed<ConnectBatchOpenBody>(ConnectBatchOpenBodySchema),
        }, typed<MaterialsBatchView>())
      ),
      state: batchesUpload.state,
      file: batchesUpload.file,
      remove: batchesUpload.remove,
      seal: batchesUpload.seal,
      view: protocol(
        route(connect.project.batches.view, '/:id/view', { parent: batchesBase, method: RouteMethod.GET }),
        contract.request({ params: typed<{ id: string }>(ConnectProjectIdSchema) }, typed<MaterialsBatchView>())
      ),
    },
    list: protocol(
      route(connect.project.list, '/project', { parent: base, method: RouteMethod.GET }),
      contract(typed()),
    ),
    attach: protocol(
      route(connect.project.attach, '/project/attach', {
        parent: base, method: RouteMethod.POST
      }),
      contract.request({ body: typed<ConnectAttachBody>(ConnectAttachBodySchema) }, typed())
    ),
    confirm: protocol(
      route(connect.project.confirm, '/project/:id/confirm', {
        parent: base, method: RouteMethod.POST
      }),
      contract.request({ params: typed<{ id: string }>(ConnectProjectIdSchema), body: typed<ConnectConfirmBody>(ConnectConfirmBodySchema) }, typed<ConnectProjectStatus>())
    ),
    // `confirm` with the references refreshed from the confirmed specification before the files are
    // placed: the same body and answer, a route of its own.
    confirmWithReferences: protocol(
      route(connect.project.confirmWithReferences, '/project/:id/confirm-with-references', {
        parent: base, method: RouteMethod.POST
      }),
      contract.request({ params: typed<{ id: string }>(ConnectProjectIdSchema), body: typed<ConnectConfirmBody>(ConnectConfirmBodySchema) }, typed<ConnectProjectStatus>())
    ),
    // `confirmWithReferences` with the choice at the specification approval — the preview only, or the
    // init's spec implemented right away (the spec gate asked at the confirm): the same answer.
    confirmImplementation: protocol(
      route(connect.project.confirmImplementation, '/project/:id/confirm-implementation', {
        parent: base, method: RouteMethod.POST
      }),
      contract.request({ params: typed<{ id: string }>(ConnectProjectIdSchema), body: typed<ConnectConfirmImplementationBody>(ConnectConfirmImplementationBodySchema) }, typed<ConnectProjectStatus>())
    ),
    status: protocol(
      route(connect.project.status, '/project/:id/status', {
        parent: base, method: RouteMethod.GET
      }),
      contract.request({ params: typed<{ id: string }>(ConnectProjectIdSchema) }, typed<ConnectProjectStatus>())
    ),
    reinit: protocol(
      route(connect.project.reinit, '/project/:id/reinit', {
        parent: base, method: RouteMethod.POST
      }),
      contract.request({ params: typed<{ id: string }>(ConnectProjectIdSchema) }, typed<ConnectProjectStatus>())
    ),
    modify: protocol(
      route(connect.project.modify, '/project/:id/modify', {
        parent: base, method: RouteMethod.POST
      }),
      contract.request({ params: typed<{ id: string }>(ConnectProjectIdSchema), body: typed<ConnectModifyBody>(ConnectModifyBodySchema) }, typed<ConnectProjectStatus>())
    ),
    // A person's request, triaged first (a question, a small fix, or cards filed as theirs). Its own
    // route, so `modify` keeps its exact behaviour for every client that sends it. No payment gate on
    // the route: free flight's floor is checked inside, and a filed card's start is the person's own.
    request: protocol(
      route(connect.project.request, '/project/:id/request', {
        parent: base, method: RouteMethod.POST
      }),
      contract.request({ params: typed<{ id: string }>(ConnectProjectIdSchema), body: typed<ConnectModifyBody>(ConnectModifyBodySchema) }, typed<ConnectRequestView>())
    ),
    // `request` with the files of a request batch beside the prompt — analysed when the run starts.
    // The same answer; a route of its own, so `request` keeps its exact body. No payment gate, like `request`.
    requestWithMaterials: protocol(
      route(connect.project.requestWithMaterials, '/project/:id/request-with-materials', {
        parent: base, method: RouteMethod.POST
      }),
      contract.request({
        params: typed<{ id: string }>(ConnectProjectIdSchema),
        body: typed<ConnectRequestWithMaterialsBody>(ConnectRequestWithMaterialsBodySchema),
      }, typed<ConnectRequestView>())
    ),
    // The cards a request read beside a running card run PROPOSED (it filed nothing): listed, accepted — all or the
    // picked ones, created as the person's own and never started — or dismissed. The ownership gate alone: creating
    // a card spends nothing, and a card's start is its own gated Start.
    proposals: {
      list: protocol(
        route(connect.project.proposals.list, '/project/:id/proposals', { parent: base, method: RouteMethod.GET }),
        contract.request({ params: typed<{ id: string }>(ConnectProjectIdSchema) }, typed<ConnectProposalsView>())
      ),
      accept: protocol(
        route(connect.project.proposals.accept, '/project/:id/proposals/:messageId/accept', { parent: base, method: RouteMethod.POST }),
        contract.request({
          params: typed<ConnectProposalParams>(ConnectProposalParamsSchema),
          body: typed<ConnectProposalsAcceptBody>(ConnectProposalsAcceptBodySchema),
        }, typed<ConnectProposalResult>())
      ),
      dismiss: protocol(
        route(connect.project.proposals.dismiss, '/project/:id/proposals/:messageId/dismiss', { parent: base, method: RouteMethod.POST }),
        contract.request({ params: typed<ConnectProposalParams>(ConnectProposalParamsSchema) }, typed<ConnectProposalResult>())
      ),
    },
    rename: protocol(
      route(connect.project.rename, '/project/:id/rename', {
        parent: base, method: RouteMethod.POST
      }),
      contract.request({ params: typed<{ id: string }>(ConnectProjectIdSchema), body: typed<ConnectRenameBody>(ConnectRenameBodySchema) }, typed<ConnectProjectStatus>())
    ),
    // Irreversible: the project, its workloads, stories, documents and connector sessions go.
    destroy: protocol(
      route(connect.project.destroy, '/project/:id', {
        parent: base, method: RouteMethod.DELETE
      }),
      contract.request({ params: typed<{ id: string }>(ConnectProjectIdSchema) }, typed<ConnectProjectSummary>())
    ),
    // The web's Stop and the console's steering — the ownership gate alone: a stop spends nothing,
    // and a steering message joins a run that was paid for when it started.
    stop: protocol(
      route(connect.project.stop, '/project/:id/stop', {
        parent: base, method: RouteMethod.POST
      }),
      contract.request({
        params: typed<{ id: string }>(ConnectProjectIdSchema),
        body: typed<AgentStopArgs>(AgentStopArgsSchema),
      }, typed<ConnectAgentLock>())
    ),
    steer: protocol(
      route(connect.project.steer, '/project/:id/steer', {
        parent: base, method: RouteMethod.POST
      }),
      contract.request({
        params: typed<{ id: string }>(ConnectProjectIdSchema),
        body: typed<AgentSteerArgs>(AgentSteerArgsSchema),
      }, typed<AgentSteerResult>())
    ),
    // `steer` with the files of a steer batch — the same answer; a route of its own, `steer`'s body is closed.
    steerWithMaterials: protocol(
      route(connect.project.steerWithMaterials, '/project/:id/steer-with-materials', {
        parent: base, method: RouteMethod.POST
      }),
      contract.request({
        params: typed<{ id: string }>(ConnectProjectIdSchema),
        body: typed<ConnectSteerWithMaterialsBody>(ConnectSteerWithMaterialsBodySchema),
      }, typed<AgentSteerResult>())
    ),
    // The web's Run all, never under a story path. No payment gate on the route: each story's start
    // is admitted by the story gate inside, exactly as a person's Start is.
    batch: {
      start: protocol(
        route(connect.project.batch.start, '/project/:id/batch', {
          parent: base, method: RouteMethod.POST
        }),
        contract.request({
          params: typed<{ id: string }>(ConnectProjectIdSchema),
          body: typed<WorkcardBatchStartArgs>(WorkcardBatchStartArgsSchema),
        }, typed<WorkcardBatchView>())
      ),
      get: protocol(
        route(connect.project.batch.get, '/project/:id/batch', {
          parent: base, method: RouteMethod.GET
        }),
        contract.request({ params: typed<{ id: string }>(ConnectProjectIdSchema) }, typed<WorkcardBatchView | null>())
      ),
      cancel: protocol(
        route(connect.project.batch.cancel, '/project/:id/batch/cancel', {
          parent: base, method: RouteMethod.POST
        }),
        contract.request({ params: typed<{ id: string }>(ConnectProjectIdSchema) }, typed<WorkcardBatchView>())
      ),
    },
    // The project's agent activity by cursor — the browser's project socket, polled; the ownership gate alone.
    activity: protocol(
      route(connect.project.activity, '/project/:id/activity', {
        parent: base, method: RouteMethod.GET
      }),
      contract.request({
        params: typed<{ id: string }>(ConnectProjectIdSchema),
        query: typed<ConnectActivityQuery>(ConnectActivityQuerySchema),
      }, typed<ConnectFeedPage>())
    ),
    // The project's inference override: read free, set under the local-LLM payment gate — its
    // browser twin's; `null` unsets the override.
    llm: {
      get: protocol(
        route(connect.project.llm.get, '/project/:id/llm', { parent: base, method: RouteMethod.GET }),
        contract.request({ params: typed<{ id: string }>(ConnectProjectIdSchema) }, typed<ConnectProjectSettings>()),
      ),
      set: protocol(
        route(connect.project.llm.set, '/project/:id/llm', { parent: base, method: RouteMethod.POST }),
        contract.request({
          params: typed<{ id: string }>(ConnectProjectIdSchema),
          body: typed<ConnectProjectLlmBody>(ConnectProjectLlmBodySchema),
        }, typed<ConnectProjectSettings>()),
        paid,
      ),
    },
    // Planning kits: one path, read and applied under the owned base like every project route.
    kit: {
      describe: protocol(
        route(connect.project.kit.describe, '/project/:id/kits', {
          parent: base, method: RouteMethod.GET,
        }),
        contract.request({ params: typed<{ id: string }>(ConnectProjectIdSchema) }, typed<ConnectKitDescribe>()),
      ),
      apply: protocol(
        route(connect.project.kit.apply, '/project/:id/kits', {
          parent: base, method: RouteMethod.POST,
        }),
        contract.request({
          params: typed<{ id: string }>(ConnectProjectIdSchema),
          body: typed<ConnectKitApplyBody>(ConnectKitApplyBodySchema),
        }, typed<ConnectKitApplyResult>()),
      ),
    },
    // The project's applications: the map, and — for a cloud preview — each app's live state. A new
    // route rather than a field of the project status, which an older connector might refuse.
    apps: protocol(
      route(connect.project.apps, '/project/:id/apps', { parent: base, method: RouteMethod.GET }),
      contract.request({ params: typed<{ id: string }>(ConnectProjectIdSchema) }, typed<ConnectAppsView>()),
    ),
    // Under `base` like every sibling — the guard and the ownership gate. The text settings are
    // free; the credit switch is the one route here that carries a payment gate (white label), its
    // browser twin's. `?scope=production` addresses the production workload's own rows.
    branding: {
      get: protocol(
        route(connect.project.branding.get, '/project/:id/branding', {
          parent: base, method: RouteMethod.GET,
        }),
        contract.request({
          params: typed<{ id: string }>(ConnectProjectIdSchema),
          query: typed<ConnectScopeQuery>(ConnectScopeQuerySchema),
        }, typed<ConnectProjectBranding>()),
      ),
      save: protocol(
        route(connect.project.branding.save, '/project/:id/branding', {
          parent: base, method: RouteMethod.POST,
        }),
        contract.request({
          params: typed<{ id: string }>(ConnectProjectIdSchema),
          query: typed<ConnectScopeQuery>(ConnectScopeQuerySchema),
          body: typed<ConnectProjectBrandingSave>(ConnectProjectBrandingSaveSchema),
        }, typed<ConnectProjectBranding>()),
      ),
      credit: protocol(
        route(connect.project.branding.credit, '/project/:id/branding/credit', {
          parent: base, method: RouteMethod.POST,
        }),
        contract.request({
          params: typed<{ id: string }>(ConnectProjectIdSchema),
          query: typed<ConnectScopeQuery>(ConnectScopeQuerySchema),
          body: typed<ConnectBrandingCreditBody>(ConnectBrandingCreditBodySchema),
        }, typed<ConnectProjectBranding>()),
        paidGate(ConnectPaidGate.Whitelabel),
      ),
      copyDefaults: protocol(
        route(connect.project.branding.copyDefaults, '/project/:id/branding/copy-defaults', {
          parent: base, method: RouteMethod.POST,
        }),
        contract.request({
          params: typed<{ id: string }>(ConnectProjectIdSchema),
          query: typed<ConnectScopeQuery>(ConnectScopeQuerySchema),
        }, typed<ConnectProjectBranding>()),
      ),
    },
    },

    // --- configuration -----------------------------------------------------------------------
    // The variables the generated application reads — a backend value is never answered. Nothing is
    // spent, so the owned base alone; a save of the preview's set reconfigures (and rebuilds) it.
    config: {
    get: protocol(
      route(connect.config.get, '/project/:id/config', { parent: base, method: RouteMethod.GET }),
      contract.request({
        params: typed<{ id: string }>(ConnectProjectIdSchema),
        query: typed<ConnectScopeQuery>(ConnectScopeQuerySchema),
      }, typed<ConnectProjectConfig>()),
    ),
    save: protocol(
      route(connect.config.save, '/project/:id/config', { parent: base, method: RouteMethod.POST }),
      contract.request({
        params: typed<{ id: string }>(ConnectProjectIdSchema),
        query: typed<ConnectScopeQuery>(ConnectScopeQuerySchema),
        body: typed<ConnectConfigSaveBody>(ConnectConfigSaveBodySchema),
      }, typed<ConnectProjectConfig>()),
    ),
    // The platform's own agent reads the generated sources again for the variables they declare.
    recollect: protocol(
      route(connect.config.recollect, '/project/:id/config/recollect', { parent: base, method: RouteMethod.POST }),
      contract.request({ params: typed<{ id: string }>(ConnectProjectIdSchema) }, typed<ConnectProjectConfig>()),
    ),
    },

    story: {
    status: protocol(
      route(connect.story.status, '/project/:id/story/:storyId/status', {
        parent: base, method: RouteMethod.GET
      }),
      contract.request({
        params: typed<{ id: string, storyId: string }>(ConnectStoryParamsSchema),
      }, typed<ConnectStoryStatus>())
    ),

    },

    // Work cards of every type: one card's composed status, Run together, Run all (the proposal
    // first, then the accepted assignment), a container's re-run and a blocked card's repair. The ownership gate alone — no
    // payment gate on a route, as on the web's twins: every start inside is admitted like a person's Start.
    cards: {
      status: protocol(
        route(connect.cards.status, '/project/:id/cards/:cardId/status', { parent: base, method: RouteMethod.GET }),
        contract.request({ params: typed<ConnectCardParams>(ConnectCardParamsSchema) }, typed<ConnectCardStatus>())
      ),
      together: protocol(
        route(connect.cards.together, '/project/:id/cards/together', { parent: base, method: RouteMethod.POST }),
        contract.request({
          params: typed<{ id: string }>(ConnectProjectIdSchema),
          body: typed<ConnectCardsTogetherBody>(ConnectCardsTogetherBodySchema),
        }, typed<ConnectCardsTogetherView>())
      ),
      plan: protocol(
        route(connect.cards.plan, '/project/:id/cards/plan', { parent: base, method: RouteMethod.GET }),
        contract.request({ params: typed<{ id: string }>(ConnectProjectIdSchema) }, typed<ConnectCardsPlanView>())
      ),
      runAll: protocol(
        route(connect.cards.runAll, '/project/:id/cards/run-all', { parent: base, method: RouteMethod.POST }),
        contract.request({
          params: typed<{ id: string }>(ConnectProjectIdSchema),
          body: typed<ConnectCardsRunAllBody>(ConnectCardsRunAllBodySchema),
        }, typed<WorkcardBatchView>())
      ),
      // A container started again for exactly its failed or unfinished members — the person's Start.
      rerun: protocol(
        route(connect.cards.rerun, '/project/:id/cards/rerun', { parent: base, method: RouteMethod.POST }),
        contract.request({
          params: typed<{ id: string }>(ConnectProjectIdSchema),
          body: typed<ConnectCardsRerunBody>(ConnectCardsRerunBodySchema),
        }, typed<ConnectCardsRerunView>())
      ),
      // A card whose design a design-repair contradiction blocked: a free-flight fix of the project's code, then the
      // card's last assignment started again — the person's own (the free-flight floor, then the card's own gate).
      repair: protocol(
        route(connect.cards.repair, '/project/:id/cards/repair', { parent: base, method: RouteMethod.POST }),
        contract.request({
          params: typed<{ id: string }>(ConnectProjectIdSchema),
          body: typed<ConnectCardsRepairBody>(ConnectCardsRepairBodySchema),
        }, typed<ConnectCardsRepairView>())
      ),
      // The person's Start without the browser tests (Develop only): the card's own `start` with `fields.e2e: false`
      // — its own gate, as any Start.
      developOnly: protocol(
        route(connect.cards.developOnly, '/project/:id/cards/develop-only', { parent: base, method: RouteMethod.POST }),
        contract.request({
          params: typed<{ id: string }>(ConnectProjectIdSchema),
          body: typed<ConnectCardsDevelopOnlyBody>(ConnectCardsDevelopOnlyBodySchema),
        }, typed<ConnectCardsDevelopOnlyView>())
      ),
      // The card's batch and one of its files' text — reads; its files are uploaded through `project.batches`.
      materials: {
        get: protocol(
          route(connect.cards.materials.get, '/project/:id/cards/:cardId/materials', { parent: base, method: RouteMethod.GET }),
          contract.request({ params: typed<ConnectCardParams>(ConnectCardParamsSchema) }, typed<ConnectCardMaterials>())
        ),
        read: protocol(
          route(connect.cards.materials.read, '/project/:id/cards/:cardId/materials/content', {
            parent: base, method: RouteMethod.GET,
          }),
          contract.request({
            params: typed<ConnectCardParams>(ConnectCardParamsSchema),
            query: typed<ConnectMaterialQuery>(ConnectMaterialQuerySchema),
          }, typed<ConnectMaterialText>())
        ),
      },
      // The card's references switch — its batch created when it has none.
      references: protocol(
        route(connect.cards.references, '/project/:id/cards/:cardId/references', { parent: base, method: RouteMethod.POST }),
        contract.request({
          params: typed<ConnectCardParams>(ConnectCardParamsSchema),
          body: typed<ConnectCardReferencesBody>(ConnectCardReferencesBodySchema),
        }, typed<ConnectCardMaterials>())
      ),
      // Where the card's runs stand, step by step — a read, as the web's card shows it.
      flow: protocol(
        route(connect.cards.flow, '/project/:id/cards/:cardId/flow', { parent: base, method: RouteMethod.GET }),
        contract.request({ params: typed<ConnectCardParams>(ConnectCardParamsSchema) }, typed<ConnectCardFlow>())
      ),
    },

    // The project's records — entities, screens, layouts, tests — as the web's Knowledge screen reads and writes
    // them: the ownership gate alone, the planning rules of a person's write.
    records: {
      list: protocol(
        route(connect.records.list, '/project/:id/records', { parent: base, method: RouteMethod.GET }),
        contract.request({
          params: typed<{ id: string }>(ConnectProjectIdSchema),
          query: typed<ConnectRecordsQuery>(ConnectRecordsQuerySchema),
        }, typed<ConnectRecordsView>())
      ),
      get: protocol(
        route(connect.records.get, '/project/:id/records/:kind/:key', { parent: base, method: RouteMethod.GET }),
        contract.request({ params: typed<ConnectRecordParams>(ConnectRecordParamsSchema) }, typed<ConnectRecordView>())
      ),
      save: protocol(
        route(connect.records.save, '/project/:id/records/:kind/:key', { parent: base, method: RouteMethod.POST }),
        contract.request({
          params: typed<ConnectRecordParams>(ConnectRecordParamsSchema),
          body: typed<ConnectRecordSaveBody>(ConnectRecordSaveBodySchema),
        }, typed<ConnectRecordSaved>())
      ),
      remove: protocol(
        route(connect.records.remove, '/project/:id/records/:kind/:key', { parent: base, method: RouteMethod.DELETE }),
        contract.request({ params: typed<ConnectRecordParams>(ConnectRecordParamsSchema) }, typed<ConnectRecordRemoved>())
      ),
    },

    // --- generated files and conversion ----------------------------------------------------
    // One file at one path — read, written whole, deleted — under the owned base and no payment
    // gate, exactly like the web editor's routes. A write and a delete rebuild the preview.
    files: {
    list: protocol(
      route(connect.files.list, '/project/:id/files', { parent: base, method: RouteMethod.GET }),
      contract.request({ params: typed<{ id: string }>(ConnectProjectIdSchema) }, typed<string[]>()),
    ),
    get: protocol(
      route(connect.files.get, '/project/:id/files/content', { parent: base, method: RouteMethod.GET }),
      contract.request({
        params: typed<{ id: string }>(ConnectProjectIdSchema),
        query: typed<ConnectFileQuery>(ConnectFileQuerySchema),
      }, typed<ConnectFileContent>()),
    ),
    save: protocol(
      route(connect.files.save, '/project/:id/files/content', { parent: base, method: RouteMethod.POST }),
      contract.request({
        params: typed<{ id: string }>(ConnectProjectIdSchema),
        body: typed<ConnectFileSaveBody>(ConnectFileSaveBodySchema),
      }, typed<ConnectFileWritten>()),
    ),
    remove: protocol(
      route(connect.files.remove, '/project/:id/files/content', { parent: base, method: RouteMethod.DELETE }),
      contract.request({
        params: typed<{ id: string }>(ConnectProjectIdSchema),
        query: typed<ConnectFileQuery>(ConnectFileQuerySchema),
      }, typed<ConnectFileWritten>()),
    ),
    meta: protocol(
      route(connect.files.meta, '/project/:id/files/meta', { parent: base, method: RouteMethod.GET }),
      contract.request({
        params: typed<{ id: string }>(ConnectProjectIdSchema),
        query: typed<ConnectFileMetaQuery>(ConnectFileMetaQuerySchema),
      }, typed<string[]>()),
    ),
    // The preview tree's changes by cursor — the web editor's watch socket, polled.
    changes: protocol(
      route(connect.files.changes, '/project/:id/files/changes', { parent: base, method: RouteMethod.GET }),
      contract.request({
        params: typed<{ id: string }>(ConnectProjectIdSchema),
        query: typed<ConnectFeedQuery>(ConnectFeedQuerySchema),
      }, typed<ConnectFileChanges>()),
    ),
    // A write and a delete STARTED: each answers at once with its operation (`queued`) — the released
    // `save` and `remove` bodies — and `operation` reads it back (held up to `wait` seconds) until a
    // verdict: `saved`, `failed`, `lost`, or `expired` when no record is kept. Nothing waits on the
    // agent's work, so nothing outlasts an edge; the same owned base, no payment gate.
    write: protocol(
      route(connect.files.write, '/project/:id/files/write', { parent: base, method: RouteMethod.POST }),
      contract.request({
        params: typed<{ id: string }>(ConnectProjectIdSchema),
        body: typed<ConnectFileSaveBody>(ConnectFileSaveBodySchema),
      }, typed<ConnectFileOperation>()),
    ),
    removal: protocol(
      route(connect.files.removal, '/project/:id/files/removal', { parent: base, method: RouteMethod.POST }),
      contract.request({
        params: typed<{ id: string }>(ConnectProjectIdSchema),
        body: typed<ConnectFileQuery>(ConnectFileQuerySchema),
      }, typed<ConnectFileOperation>()),
    ),
    operation: protocol(
      route(connect.files.operation, '/project/:id/files/operation/:operation', { parent: base, method: RouteMethod.GET }),
      contract.request({
        params: typed<ConnectFileOperationParams>(ConnectFileOperationParamsSchema),
        query: typed<ConnectFileOperationQuery>(ConnectFileOperationQuerySchema),
      }, typed<ConnectFileOperation>()),
    ),
    },

    // --- the preview workload and the organization's workloads -----------------------------
    // The web's sandbox controls: each answers the preview workload as it then stands. Nothing is
    // spent, so the owned base alone.
    sandbox: {
    run: protocol(
      route(connect.sandbox.run, '/project/:id/sandbox/run', { parent: base, method: RouteMethod.POST }),
      contract.request({ params: typed<{ id: string }>(ConnectProjectIdSchema) }, typed<ConnectSlotView>()),
    ),
    restart: protocol(
      route(connect.sandbox.restart, '/project/:id/sandbox/restart', { parent: base, method: RouteMethod.POST }),
      contract.request({ params: typed<{ id: string }>(ConnectProjectIdSchema) }, typed<ConnectSlotView>()),
    ),
    stop: protocol(
      route(connect.sandbox.stop, '/project/:id/sandbox/stop', { parent: base, method: RouteMethod.POST }),
      contract.request({ params: typed<{ id: string }>(ConnectProjectIdSchema) }, typed<ConnectSlotView>()),
    ),
    rebuild: protocol(
      route(connect.sandbox.rebuild, '/project/:id/sandbox/rebuild', { parent: base, method: RouteMethod.POST }),
      contract.request({ params: typed<{ id: string }>(ConnectProjectIdSchema) }, typed<ConnectSlotView>()),
    ),
    // One app of the preview restarted while its siblings keep serving; the answer is the apps.
    restartApp: protocol(
      route(connect.sandbox.restartApp, '/project/:id/sandbox/apps/:app/restart', { parent: base, method: RouteMethod.POST }),
      contract.request({
        params: typed<ConnectAppParams>(ConnectAppParamsSchema),
        body: typed<ConnectAppRestartBody>(ConnectAppRestartBodySchema),
      }, typed<ConnectAppsView>()),
    ),
    },

    // The project's app structure, changed by the person: each change is its own short run under the
    // project lock, answered with the apps as they then stand. Under `base` — the guard and the
    // ownership gate; free flight's floor is the handler's, never a payment gate.
    apps: {
    add: protocol(
      route(connect.apps.add, '/project/:id/apps/add', { parent: base, method: RouteMethod.POST }),
      contract.request({ ...projectParams, body: typed<ConnectAppAddBody>(ConnectAppAddBodySchema) }, typed<ConnectAppsChangeView>()),
    ),
    addArea: protocol(
      route(connect.apps.addArea, '/project/:id/apps/areas/add', { parent: base, method: RouteMethod.POST }),
      contract.request({ ...projectParams, body: typed<ConnectAreaAddBody>(ConnectAreaAddBodySchema) }, typed<ConnectAppsChangeView>()),
    ),
    bindArea: protocol(
      route(connect.apps.bindArea, '/project/:id/apps/areas/bind', { parent: base, method: RouteMethod.POST }),
      contract.request({ ...projectParams, body: typed<ConnectAreaBindBody>(ConnectAreaBindBodySchema) }, typed<ConnectAppsChangeView>()),
    ),
    },

    slot: {
    list: protocol(
      route(connect.slot.list, '/slot', { parent: base, method: RouteMethod.GET }),
      contract(typed<ConnectSlotView[]>()),
    ),
    },

    // --- how the platform sees the caller ------------------------------------------------------
    // The edition the `x-viable-client` header named, the door and whether it may infer. A new route
    // rather than a field on an existing answer, which an older connector might refuse.
    client: {
    identify: protocol(
      route(connect.client.identify, '/client', { parent: base, method: RouteMethod.GET }),
      contract(typed<ConnectClientView>()),
    ),
    },

    // --- git and GitHub ---------------------------------------------------------------------
    // The web Git dialog's own calls, under the owned base and no payment gate — nothing is spent.
    // GitHub is AUTHORIZED here (the answer is the address the person opens) and never completed:
    // GitHub returns to the platform's web application, which completes it. No answer carries the
    // GitHub token.
    git: {
    status: protocol(
      route(connect.git.status, '/project/:id/git', { parent: base, method: RouteMethod.GET }),
      contract.request({ params: typed<{ id: string }>(ConnectProjectIdSchema) }, typed<ConnectGitState>()),
    ),
    log: protocol(
      route(connect.git.log, '/project/:id/git/log', { parent: base, method: RouteMethod.GET }),
      contract.request({ params: typed<{ id: string }>(ConnectProjectIdSchema) }, typed<ConnectGitCommit[]>()),
    ),
    commit: protocol(
      route(connect.git.commit, '/project/:id/git/commit', { parent: base, method: RouteMethod.POST }),
      contract.request({
        params: typed<{ id: string }>(ConnectProjectIdSchema),
        body: typed<ConnectGitCommitBody>(ConnectGitCommitBodySchema),
      }, typed<ConnectGitCommitResult>()),
    ),
    discard: protocol(
      route(connect.git.discard, '/project/:id/git/discard', { parent: base, method: RouteMethod.POST }),
      contract.request({ params: typed<{ id: string }>(ConnectProjectIdSchema) }, typed<ConnectGitStatus>()),
    ),
    revert: protocol(
      route(connect.git.revert, '/project/:id/git/revert', { parent: base, method: RouteMethod.POST }),
      contract.request({
        params: typed<{ id: string }>(ConnectProjectIdSchema),
        body: typed<ConnectGitRevertBody>(ConnectGitRevertBodySchema),
      }, typed<ConnectGitRevertResult>()),
    ),
    },

    github: {
    authorize: protocol(
      route(connect.github.authorize, '/project/:id/github/authorize', { parent: base, method: RouteMethod.POST }),
      contract.request({ params: typed<{ id: string }>(ConnectProjectIdSchema) }, typed<ConnectGithubAuthorize>()),
    ),
    publish: protocol(
      route(connect.github.publish, '/project/:id/github/publish', { parent: base, method: RouteMethod.POST }),
      contract.request({
        params: typed<{ id: string }>(ConnectProjectIdSchema),
        body: typed<ConnectGithubPublishBody>(ConnectGithubPublishBodySchema),
      }, typed<ConnectGithubConnection>()),
    ),
    push: protocol(
      route(connect.github.push, '/project/:id/github/push', { parent: base, method: RouteMethod.POST }),
      contract.request({ params: typed<{ id: string }>(ConnectProjectIdSchema) }, typed<ConnectGitSyncResult>()),
    ),
    pull: protocol(
      route(connect.github.pull, '/project/:id/github/pull', { parent: base, method: RouteMethod.POST }),
      contract.request({ params: typed<{ id: string }>(ConnectProjectIdSchema) }, typed<ConnectGitSyncResult>()),
    ),
    disconnect: protocol(
      route(connect.github.disconnect, '/project/:id/github/disconnect', { parent: base, method: RouteMethod.POST }),
      contract.request({ params: typed<{ id: string }>(ConnectProjectIdSchema) }, typed<ConnectGithubDisconnected>()),
    ),
    repos: protocol(
      route(connect.github.repos, '/project/:id/github/repos', { parent: base, method: RouteMethod.GET }),
      contract.request({
        params: typed<{ id: string }>(ConnectProjectIdSchema),
        query: typed<ConnectGithubRepoQuery>(ConnectGithubRepoQuerySchema),
      }, typed<ConnectGithubRepoList>()),
    ),
    branches: protocol(
      route(connect.github.branches, '/project/:id/github/branches', { parent: base, method: RouteMethod.GET }),
      contract.request({
        params: typed<{ id: string }>(ConnectProjectIdSchema),
        query: typed<ConnectGithubBranchQuery>(ConnectGithubBranchQuerySchema),
      }, typed<ConnectGithubBranchList>()),
    ),
    link: protocol(
      route(connect.github.link, '/project/:id/github/link', { parent: base, method: RouteMethod.POST }),
      contract.request({
        params: typed<{ id: string }>(ConnectProjectIdSchema),
        body: typed<ConnectGithubLinkBody>(ConnectGithubLinkBodySchema),
      }, typed<ConnectGithubLinked>()),
    ),
    },

    // --- the production workload ----------------------------------------------------------
    // The web Publish dialog's own calls. Each carries exactly its browser twin's payment gate: a
    // publish holds a published-sites unit (the LIMIT gate), attaching a custom domain and the
    // standalone sign-in are capabilities; the status, restart, stop, verify and detach are owned
    // calls alone (a restart of a stopped site takes its unit in the handler, as the browser's does).
    production: {
    status: protocol(
      route(connect.production.status, '/project/:id/production', { parent: base, method: RouteMethod.GET }),
      contract.request({ params: typed<{ id: string }>(ConnectProjectIdSchema) }, typed<ConnectProductionStatus>()),
    ),
    publish: protocol(
      route(connect.production.publish, '/project/:id/production/publish', { parent: base, method: RouteMethod.POST }),
      contract.request({ params: typed<{ id: string }>(ConnectProjectIdSchema) }, typed<ConnectProductionStatus>()),
      paidGate(ConnectPaidGate.PublishedSites),
    ),
    restart: protocol(
      route(connect.production.restart, '/project/:id/production/restart', { parent: base, method: RouteMethod.POST }),
      contract.request({ params: typed<{ id: string }>(ConnectProjectIdSchema) }, typed<ConnectProductionStatus>()),
    ),
    stop: protocol(
      route(connect.production.stop, '/project/:id/production/stop', { parent: base, method: RouteMethod.POST }),
      contract.request({ params: typed<{ id: string }>(ConnectProjectIdSchema) }, typed<ConnectProductionStatus>()),
    ),
    domain: {
      attach: protocol(
        route(connect.production.domain.attach, '/project/:id/production/domain/attach', { parent: base, method: RouteMethod.POST }),
        contract.request({
          params: typed<{ id: string }>(ConnectProjectIdSchema),
          body: typed<ConnectProductionDomainBody>(ConnectProductionDomainBodySchema),
        }, typed<ConnectProductionDomain | null>()),
        paidGate(ConnectPaidGate.CustomDomain),
      ),
      verify: protocol(
        route(connect.production.domain.verify, '/project/:id/production/domain/verify', { parent: base, method: RouteMethod.POST }),
        contract.request({ params: typed<{ id: string }>(ConnectProjectIdSchema) }, typed<ConnectProductionDomain | null>()),
      ),
      detach: protocol(
        route(connect.production.domain.detach, '/project/:id/production/domain/detach', { parent: base, method: RouteMethod.POST }),
        contract.request({ params: typed<{ id: string }>(ConnectProjectIdSchema) }, typed<ConnectProductionDomain | null>()),
      ),
    },
    auth: {
      get: protocol(
        route(connect.production.auth.get, '/project/:id/production/auth', { parent: base, method: RouteMethod.GET }),
        contract.request({ params: typed<{ id: string }>(ConnectProjectIdSchema) }, typed<ConnectProductionAuth>()),
        paidGate(ConnectPaidGate.ProductionStandalone),
      ),
      redirects: protocol(
        route(connect.production.auth.redirects, '/project/:id/production/auth/redirects', { parent: base, method: RouteMethod.POST }),
        contract.request({
          params: typed<{ id: string }>(ConnectProjectIdSchema),
          body: typed<ConnectProductionRedirectsBody>(ConnectProductionRedirectsBodySchema),
        }, typed<ConnectProductionRedirects>()),
        paidGate(ConnectPaidGate.ProductionStandalone),
      ),
    },
    },

    convert: {
    create: protocol(
      route(connect.convert.create, '/convert', { parent: base, method: RouteMethod.POST }),
      contract.request({ body: typed<ConnectConvertCreateBody>(ConnectConvertCreateBodySchema) }, typed<ConversionStatusView>()),
    ),
    // `create` with the person's blueprint and case (each absent Auto), settled at import: the same answer.
    createWithChoice: protocol(
      route(connect.convert.createWithChoice, '/convert/with-choice', { parent: base, method: RouteMethod.POST }),
      contract.request({
        body: typed<ConnectConvertCreateWithChoiceBody>(ConnectConvertCreateWithChoiceBodySchema),
      }, typed<ConversionStatusView>()),
    ),
    check: protocol(
      route(connect.convert.check, '/convert/:id/check', { parent: base, method: RouteMethod.GET }),
      contract.request({ params: typed<{ id: string }>(ConnectProjectIdSchema) }, typed<ConvertCheck>()),
    ),
    start: protocol(
      route(connect.convert.start, '/convert/:id/start', { parent: base, method: RouteMethod.POST }),
      contract.request({
        params: typed<{ id: string }>(ConnectProjectIdSchema),
        body: typed<ConnectConvertStartBody>(ConnectConvertStartBodySchema),
      }, typed<ConversionStatusView>()),
    ),
    proceed: protocol(
      route(connect.convert.proceed, '/convert/:id/proceed', { parent: base, method: RouteMethod.POST }),
      contract.request({
        params: typed<{ id: string }>(ConnectProjectIdSchema),
        body: typed<ConnectConvertProceedBody>(ConnectConvertProceedBodySchema),
      }, typed<ConversionStatusView>()),
    ),
    status: protocol(
      route(connect.convert.status, '/convert/:id', { parent: base, method: RouteMethod.GET }),
      contract.request({ params: typed<{ id: string }>(ConnectProjectIdSchema) }, typed<ConversionStatusView>()),
    ),
    purge: protocol(
      route(connect.convert.purge, '/convert/:id/purge', { parent: base, method: RouteMethod.POST }),
      contract.request({ params: typed<{ id: string }>(ConnectProjectIdSchema) }, typed<ConversionStatusView>()),
    ),
    },

    inquiry: {
    answer: protocol(
      route(connect.inquiry.answer, '/project/:id/inquiry/:inquiryId', {
        parent: base, method: RouteMethod.POST,
      }),
      contract.request({
        params: typed<{ id: string, inquiryId: string }>(ConnectInquiryParamsSchema),
        body: typed<ConnectInquiryAnswerBody>(InquiryAnswerSchema),
      }, typed()),
    ),
    },

    // --- the generated app's sign-in (its IAM) ----------------------------------------------
    // The owner console's own calls, per project and per app (`scope`: the preview's client by
    // default, or production's), under the ownership gate alone — exactly their browser twins'
    // (`back.iam.*`). The bodies are the browser's own schemas; every write is a POST, a remove's
    // `scope` rides in its body; a read takes it in the query. No staff-synchronization twin.
    iam: {
    permissions: protocol(
      route(connect.iam.permissions, '/project/:id/iam/permissions', { parent: base, method: RouteMethod.GET }),
      contract.request({ ...projectParams, ...scopeQuery }, typed<IamPermissionsResponse>()),
    ),
    defaultUpdate: protocol(
      route(connect.iam.defaultUpdate, '/project/:id/iam/permissions/default', { parent: base, method: RouteMethod.POST }),
      contract.request({ ...projectParams, body: typed<IamDefinitionUpdate>(IamDefinitionUpdateSchema) }, typed<IamPermissionDefinition>()),
    ),
    grants: {
      list: protocol(
        route(connect.iam.grants.list, '/project/:id/iam/grants', { parent: base, method: RouteMethod.GET }),
        contract.request({ ...projectParams, query: typed<IamGrantsQuery>(IamGrantsQuerySchema) }, typed<IamGrantsResponse>()),
      ),
      assign: protocol(
        route(connect.iam.grants.assign, '/project/:id/iam/grants', { parent: base, method: RouteMethod.POST }),
        contract.request({ ...projectParams, body: typed<IamAssignGrant>(IamAssignGrantSchema) }, typed<IamGrant>()),
      ),
      revoke: protocol(
        route(connect.iam.grants.revoke, '/project/:id/iam/grants/revoke', { parent: base, method: RouteMethod.POST }),
        contract.request({ ...projectParams, body: typed<IamRevokeGrant>(IamRevokeGrantSchema) }, typed<undefined>()),
      ),
    },
    users: {
      list: protocol(
        route(connect.iam.users.list, '/project/:id/iam/users', { parent: base, method: RouteMethod.GET }),
        contract.request({ ...projectParams, ...scopeQuery }, typed<IamUsersResponse>()),
      ),
      invite: protocol(
        route(connect.iam.users.invite, '/project/:id/iam/users', { parent: base, method: RouteMethod.POST }),
        contract.request({ ...projectParams, body: typed<IamProjectUserInvite>(IamProjectUserInviteSchema) }, typed<IamUser>()),
      ),
      update: protocol(
        route(connect.iam.users.update, '/project/:id/iam/users/:profileId', { parent: base, method: RouteMethod.POST }),
        contract.request({ ...userParams, body: typed<IamProjectUserUpdate>(IamProjectUserUpdateSchema) }, typed<IamUser>()),
      ),
      remove: protocol(
        route(connect.iam.users.remove, '/project/:id/iam/users/:profileId/remove', { parent: base, method: RouteMethod.POST }),
        contract.request({ ...userParams, ...scopedBody }, typed<undefined>()),
      ),
    },
    organizations: {
      list: protocol(
        route(connect.iam.organizations.list, '/project/:id/iam/organizations', { parent: base, method: RouteMethod.GET }),
        contract.request({ ...projectParams, ...scopeQuery }, typed<IamOrganizationsResponse>()),
      ),
      update: protocol(
        route(connect.iam.organizations.update, organization, { parent: base, method: RouteMethod.POST }),
        contract.request({ ...organizationParams, body: typed<IamOrganizationEdit>(IamOrganizationEditSchema) }, typed<IamOrganization>()),
      ),
      members: protocol(
        route(connect.iam.organizations.members, `${organization}/members`, { parent: base, method: RouteMethod.GET }),
        contract.request({ ...organizationParams, ...scopeQuery }, typed<IamMembersResponse>()),
      ),
      addMember: protocol(
        route(connect.iam.organizations.addMember, `${organization}/members`, { parent: base, method: RouteMethod.POST }),
        contract.request({ ...organizationParams, body: typed<IamProjectMemberInvite>(IamProjectMemberInviteSchema) }, typed<IamMember>()),
      ),
      updateMember: protocol(
        route(connect.iam.organizations.updateMember, `${organization}/members/:profileId`, { parent: base, method: RouteMethod.POST }),
        contract.request({ ...memberParams, body: typed<IamProjectMemberUpdate>(IamProjectMemberUpdateSchema) }, typed<IamMember>()),
      ),
      removeMember: protocol(
        route(connect.iam.organizations.removeMember, `${organization}/members/:profileId/remove`, { parent: base, method: RouteMethod.POST }),
        contract.request({ ...memberParams, ...scopedBody }, typed<undefined>()),
      ),
    },
    groups: {
      list: protocol(
        route(connect.iam.groups.list, `${organization}/groups`, { parent: base, method: RouteMethod.GET }),
        contract.request({ ...organizationParams, ...scopeQuery }, typed<IamGroupsResponse>()),
      ),
      ensure: protocol(
        route(connect.iam.groups.ensure, `${organization}/groups`, { parent: base, method: RouteMethod.POST }),
        contract.request({ ...organizationParams, body: typed<IamGroupCreate>(IamGroupCreateSchema) }, typed<IamGroup>()),
      ),
      update: protocol(
        route(connect.iam.groups.update, group, { parent: base, method: RouteMethod.POST }),
        contract.request({ ...groupParams, body: typed<IamGroupEdit>(IamGroupEditSchema) }, typed<IamGroup>()),
      ),
      remove: protocol(
        route(connect.iam.groups.remove, `${group}/remove`, { parent: base, method: RouteMethod.POST }),
        contract.request({ ...groupParams, ...scopedBody }, typed<undefined>()),
      ),
      members: protocol(
        route(connect.iam.groups.members, `${group}/members`, { parent: base, method: RouteMethod.GET }),
        contract.request({ ...groupParams, ...scopeQuery }, typed<IamMembersResponse>()),
      ),
      addMembers: protocol(
        route(connect.iam.groups.addMembers, `${group}/members`, { parent: base, method: RouteMethod.POST }),
        contract.request({ ...groupParams, body: typed<IamGroupMembersChange>(IamGroupMembersChangeSchema) }, typed<undefined>()),
      ),
      removeMembers: protocol(
        route(connect.iam.groups.removeMembers, `${group}/members/remove`, { parent: base, method: RouteMethod.POST }),
        contract.request({ ...groupParams, body: typed<IamGroupMembersChange>(IamGroupMembersChangeSchema) }, typed<undefined>()),
      ),
    },
    },

    // --- pipelines -------------------------------------------------------------------------
    pipeline: {
    state: protocol(
      route(connect.pipeline.state, '/pipeline/:id/:runId', {
        parent: base, method: RouteMethod.GET
      }),
      contract.request({ params: typed<ConnectPipelineParams>(ConnectPipelineParamsSchema) }, typed<ConnectPipelineState>())
    ),
    resume: protocol(
      route(connect.pipeline.resume, '/pipeline/:id/:runId/resume', {
        parent: base, method: RouteMethod.POST
      }),
      contract.request({ params: typed<ConnectPipelineParams>(ConnectPipelineParamsSchema), body: typed<ConnectPipelineResumeBody>(ConnectPipelineResumeBodySchema) }, typed<ConnectPipelineState>())
    ),
    },

    // --- request now, collect later --------------------------------------------------------
    // A delegated write answered `{ pending }` is collected here by its `x-viable-call` id: a long
    // poll under the base guard and never the paid gate — collecting is not a new use of anything.
    call: {
    collect: protocol(
      route(connect.call.collect, '/call/:callId', { parent: base, method: RouteMethod.GET }),
      contract.request({
        params: typed<ConnectCallCollectParams>(ConnectCallCollectParamsSchema),
        query: typed<ConnectCallCollectQuery>(ConnectCallCollectQuerySchema),
      }, typed<ConnectCallResult>()),
    ),
    },
  }
}

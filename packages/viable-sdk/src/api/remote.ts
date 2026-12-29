import { apiStatusHelper } from '@owlmeans/api'
import { DEFAULT_GUARD } from '@owlmeans/auth-common'
import { makeUploadClient, type UploadRunOptions } from '@owlmeans/client-upload'
import type { UploadProtocols } from '@owlmeans/upload'
import {
  connectProtocols, connectRef, type ConnectClientView, type ConnectAppAddBody, type ConnectAppRestartBody,
  type ConnectAppsChangeView, type ConnectAppsView, type ConnectAreaAddBody, type ConnectAreaAddition,
  type ConnectAreaBindBody, type AgentSteerArgs, type AgentStopArgs, type WorkcardBatchStartArgs,
  type WorkcardBatchView, type ConnectActivityQuery, type ConnectFeedQuery, type ConnectLlm,
  type ConnectProjectSettings, type ConnectAgentLock, type ConnectConfigSaveBody, type ConnectConfigScope,
  type ConnectOrganizationBrandingSave, type ConnectFileContent, type ConnectFileMetaQuery, type ConnectFileWritten,
  type ConnectFileOperation, type ConnectFileOperationQuery,
  type ConnectSlotView, type ConnectConvertCreateBody, type ConnectConvertProceedBody,
  type ConnectConvertStartBody, type ConnectKitApplyBody, type ConnectKitApplyResult, type ConnectKitDescribe,
  type ConnectOp, type ConnectOpResult, type ConnectOpSubmission, type ConnectPipelineState,
  type ConnectProjectBranding, type ConnectProjectBrandingSave, type ConnectProjectStatus, type ConnectProjectSummary,
  type ConnectSessionView, type ConnectStoryStatus, type ConnectTarget, type ConversionStatusView,
  type ConvertCheck, type InquiryAnswerPayload, type ConnectCardStatus, type ConnectCardsPlanView,
  type ConnectCardsRepairBody, type ConnectCardsRepairView, type ConnectCardsRerunBody, type ConnectCardsRerunView,
  type ConnectCardsDevelopOnlyBody, type ConnectCardsDevelopOnlyView,
  type ConnectCardFlow, type ConnectRecordRemoved, type ConnectRecordSaveBody, type ConnectRecordSaved, type ConnectRecordsView,
  type ConnectRecordView, type RecordKind,
  type ConnectCardsRunAllBody, type ConnectCardsTogetherBody, type ConnectCardsTogetherView,
  type ConnectRequestView, type CatalogueChoice, type ConnectCreateWithChoiceBody,
  type ConnectConvertCreateWithChoiceBody, type ConnectProjectStructure, type ConnectStructureSubmitBody,
  type ConnectStructureAcceptBody, type ConnectBatchOpenBody, type ConnectCardMaterials,
  type ConnectCardReferencesBody, type ConnectRequestWithMaterialsBody, type ConnectSteerWithMaterialsBody,
  type MaterialsBatchView, type ConnectProposalResult, type ConnectProposalsAcceptBody, type ConnectProposalsView,
} from '@owlmeans/viable-common'
import { TOOL_DEADLINE_MS } from '../consts.js'
import { APPS_CHANGE_TIMEOUT_MS, FILE_OPERATION_HOP_MARGIN_MS, MATERIALS_FILE_TIMEOUT_MS, NOT_FOUND } from './consts.local.js'
import type { ConnectorApi, MaterialsUploadOptions, OpenSessionArgs, ProjectEdits, ProjectImplementEdits } from '../types.js'
import type { Ctx } from './types.local.js'
import type { RemoteConnectorOptions } from './types.js'
import { planningContextOf } from '@owlmeans/client-planning'

/**
 * The connector API over HTTP.
 *
 * Every call is bounded by the tool deadline rather than left to the transport's own default: a
 * tool that outlives its host's ceiling is reported to the user as a broken server, and the true
 * answer — the platform was slow — never reaches them. Long work returns its current domain status.
 * In the delegated mode a write may wait on a model call the connector's own parent performs; the
 * context's transport names it and collects an early `{ pending }` answer, so the deadline bounds
 * each request and collect hop, never the call (and its tool answers before the call ends: the
 * handover).
 *
 * `planning` is the facade `makeSdkContext` registered with `appendPlanningClient`: its reads and
 * its execute POST carry the same tool deadline, and a commit is awaited by long polls whose HTTP
 * deadline outlasts their own hold by ten seconds. Its scope is empty on purpose — the platform
 * reads the organization and the profile from the token.
 */
export const makeRemoteConnectorApi = (context: Ctx, opts: RemoteConnectorOptions = {}): ConnectorApi => {
  const timeout = opts.timeout ?? TOOL_DEADLINE_MS
  // A scope crosses only when one is named: absent is the preview's set, and the query is a closed shape.
  const scopeOf = (scope?: ConnectConfigScope): { scope?: ConnectConfigScope } => scope != null ? { scope } : {}
  // A feed read crosses only what it names (the query is a closed shape), and a held read gets ten
  // seconds beyond its own wait — or every quiet poll would read as a dropped line.
  const feedQueryOf = (query: ConnectActivityQuery = {}): ConnectActivityQuery => ({
    ...(query.after != null ? { after: query.after } : {}),
    ...(query.limit != null ? { limit: query.limit } : {}),
    ...(query.wait != null ? { wait: query.wait } : {}),
    ...(query.detail != null ? { detail: query.detail } : {}),
  })
  const feedTimeout = (query: ConnectFeedQuery = {}): number => Math.max(timeout, ((query.wait ?? 0) + 10) * 1000)
  // A change of the apps crosses only the fields its closed body names — a host's extra keys never do.
  const areaOf = (area: ConnectAreaAddition): ConnectAreaAddition => ({
    key: area.key, kind: area.kind,
    ...(area.segment != null ? { segment: area.segment } : {}),
    ...(area.label != null ? { label: area.label } : {}),
    ...(area.restricted != null ? { restricted: area.restricted } : {}),
  })
  // The person's choice crosses only the keys its closed body names — a host's extra keys never do.
  const choiceOf = (choice: CatalogueChoice): CatalogueChoice => ({
    ...(choice.stack != null ? { stack: choice.stack } : {}),
    ...(choice.blueprint != null ? { blueprint: choice.blueprint } : {}),
    ...(choice.case != null ? { case: choice.case } : {}),
    ...(choice.botPlatforms != null ? { botPlatforms: [...choice.botPlatforms] } : {}),
    ...(choice.tenancy != null ? { tenancy: { users: choice.tenancy.users, operators: choice.tenancy.operators } } : {}),
  })
  // A change of the apps is a short RUN on the platform (minutes, its rebuild included): its call is
  // named and collected (`x-viable-call`), so this bounds only a held request — the tool answers at its own deadline.
  const appsTimeout = Math.max(timeout, APPS_CHANGE_TIMEOUT_MS)
  // The project's upload, over the tree the context bound. The connector's tree has no `open` — the
  // create with materials opens the session — so the client's own `open` is never called.
  const projectTree = connectProtocols({ guard: DEFAULT_GUARD }).project
  const materialsTree = projectTree.materials
  const uploads = makeUploadClient(context, { ...materialsTree, open: materialsTree.state } as unknown as UploadProtocols)
  // A batch's upload (a card's, a request's, a steering message's) — the same tree shape, its session the
  // batch: `open` above opens it, so the client's own `open` is never called either.
  const batchesTree = projectTree.batches
  const batchUploads = makeUploadClient(context, { ...batchesTree, open: batchesTree.state } as unknown as UploadProtocols)
  // An upload crosses only the run options named, and each file carries its own deadline.
  const uploadOptionsOf = (options: MaterialsUploadOptions): UploadRunOptions => ({
    ...(options.concurrency != null ? { concurrency: options.concurrency } : {}),
    ...(options.retries != null ? { retries: options.retries } : {}),
    ...(options.onProgress != null ? { onProgress: options.onProgress } : {}),
    ...(options.signal != null ? { signal: options.signal } : {}),
    call: { timeout: MATERIALS_FILE_TIMEOUT_MS },
  })

  return {
    openSession: async (args: OpenSessionArgs): Promise<ConnectSessionView> => {
      const { llm, ...body } = args
      // Which route is called fixes the mode: the delegated one carries the entitlement gate.
      return await context.entrypoint(llm === 'local'
        ? connectRef.session.openDelegated : connectRef.session.open
      ).call({ body, timeout: TOOL_DEADLINE_MS })
    },

    closeSession: async sessionId => {
      await context.entrypoint(connectRef.session.close).call({
        params: { sessionId }, timeout: TOOL_DEADLINE_MS,
      })
    },

    pullOps: async (sessionId, waitSec): Promise<ConnectOp[]> => await context.entrypoint(connectRef.op.pull).call({
      params: { sessionId },
      query: { wait: waitSec },
      // The long poll holds the response open on purpose; it must outlast its own wait.
      timeout: (waitSec + 10) * 1000,
    }),

    submitOp: async (sessionId, result: ConnectOpResult): Promise<ConnectOpSubmission> => await context
      .entrypoint(connectRef.op.submit).call({
      params: { sessionId, opId: result.opId }, body: result,
      timeout: TOOL_DEADLINE_MS,
    }),

    project: {
      create: async (prompt: string, target?: ConnectTarget, sessionId?: string) =>
        await context.entrypoint(connectRef.project.create).call({
          body: { prompt, ...(target != null ? { target } : {}), ...(sessionId != null ? { sessionId } : {}) },
          timeout,
        }),
      createWithReferences: async (prompt: string, target?: ConnectTarget, sessionId?: string) =>
        await context.entrypoint(connectRef.project.createWithReferences).call({
          body: { prompt, ...(target != null ? { target } : {}), ...(sessionId != null ? { sessionId } : {}) },
          timeout,
        }),
      confirm: async (id: string, edits: ProjectEdits) =>
        await context.entrypoint(connectRef.project.confirm).call({
          params: { id }, body: edits, timeout,
        }),
      confirmWithReferences: async (id: string, edits: ProjectEdits) =>
        await context.entrypoint(connectRef.project.confirmWithReferences).call({
          params: { id }, body: edits, timeout,
        }),
      confirmImplementation: async (id: string, edits: ProjectImplementEdits) =>
        await context.entrypoint(connectRef.project.confirmImplementation).call({
          params: { id }, body: edits, timeout,
        }),
      createWithChoice: async (body: ConnectCreateWithChoiceBody): Promise<ConnectProjectStatus> =>
        await context.entrypoint(connectRef.project.createWithChoice).call({
          body: {
            prompt: body.prompt,
            ...(body.target != null ? { target: body.target } : {}),
            ...(body.sessionId != null ? { sessionId: body.sessionId } : {}),
            ...choiceOf(body),
            ...(body.reviewStructure != null ? { reviewStructure: body.reviewStructure } : {}),
            ...(body.materials != null ? { materials: { files: body.materials.files, bytes: body.materials.bytes } } : {}),
          },
          timeout,
        }),
      structure: async (id: string): Promise<ConnectProjectStructure> =>
        await context.entrypoint(connectRef.project.structure.get).call({ params: { id }, timeout }),
      submitStructure: async (id: string, body: ConnectStructureSubmitBody): Promise<ConnectProjectStructure> =>
        await context.entrypoint(connectRef.project.structure.submit).call({
          params: { id },
          body: {
            revision: body.revision,
            ...(body.choice != null ? { choice: choiceOf(body.choice) } : {}),
            ...(body.structure != null ? { structure: body.structure } : {}),
            ...(body.advise != null ? { advise: body.advise } : {}),
            ...(body.ideas != null ? { ideas: body.ideas } : {}),
            ...(body.confirm != null ? { confirm: body.confirm } : {}),
          },
          timeout,
        }),
      acceptStructure: async (id: string, body: ConnectStructureAcceptBody): Promise<ConnectProjectStructure> =>
        await context.entrypoint(connectRef.project.structure.accept).call({
          params: { id },
          body: {
            revision: body.revision,
            blueprint: body.blueprint,
            case: body.case,
            ...(body.botPlatforms != null && body.botPlatforms.length > 0 ? { botPlatforms: body.botPlatforms } : {}),
            ...(body.tenancy != null ? { tenancy: { users: body.tenancy.users, operators: body.tenancy.operators } } : {}),
            ...(body.structure != null ? { structure: body.structure } : {}),
            agreed: true,
          },
          timeout,
        }),
      list: async () => await context.entrypoint(connectRef.project.list).call({ timeout }),
      status: async (id: string): Promise<ConnectProjectStatus> => await context
        .entrypoint(connectRef.project.status).call({ params: { id }, timeout }),
      attach: async args => await context.entrypoint(connectRef.project.attach).call({
        body: args, timeout,
      }),
      reinit: async (id: string): Promise<ConnectProjectStatus> => await context
        .entrypoint(connectRef.project.reinit).call({ params: { id }, timeout }),
      modify: async (id: string, prompt: string) =>
        await context.entrypoint(connectRef.project.modify).call({
          params: { id }, body: { prompt }, timeout,
        }),
      request: async (id: string, prompt: string): Promise<ConnectRequestView> =>
        await context.entrypoint(connectRef.project.request).call({
          params: { id }, body: { prompt }, timeout,
        }),
      // Only what was named crosses the wire: without a batch the body is `request`'s own prompt.
      requestWithMaterials: async (id: string, body: ConnectRequestWithMaterialsBody): Promise<ConnectRequestView> =>
        await context.entrypoint(connectRef.project.requestWithMaterials).call({
          params: { id }, body: { prompt: body.prompt, ...(body.batch != null ? { batch: body.batch } : {}) }, timeout,
        }),
      // An accept files cards (each a planning Create the platform formats): named and collected in every mode.
      proposals: {
        list: async (id: string): Promise<ConnectProposalsView> => await context
          .entrypoint(connectRef.project.proposals.list).call({ params: { id }, timeout }),
        // Only the picks named cross the wire: the body is a closed shape, and none means every card.
        accept: async (id: string, messageId: string, body: ConnectProposalsAcceptBody): Promise<ConnectProposalResult> =>
          await context.entrypoint(connectRef.project.proposals.accept).call({
            params: { id, messageId }, body: { ...(body.items != null ? { items: [...body.items] } : {}) }, timeout,
          }),
        dismiss: async (id: string, messageId: string): Promise<ConnectProposalResult> => await context
          .entrypoint(connectRef.project.proposals.dismiss).call({ params: { id, messageId }, timeout }),
      },
      rename: async (id: string, name: string, description?: string) =>
        await context.entrypoint(connectRef.project.rename).call({
          params: { id }, body: { name, ...(description != null ? { description } : {}) }, timeout,
        }),
      kitDescribe: async (id: string): Promise<ConnectKitDescribe> => await context
        .entrypoint(connectRef.project.kit.describe).call({ params: { id }, timeout }),
      kitApply: async (id: string, body: ConnectKitApplyBody): Promise<ConnectKitApplyResult> =>
        await context.entrypoint(connectRef.project.kit.apply).call({
          params: { id }, body, timeout,
        }),
      destroy: async (id: string): Promise<ConnectProjectSummary> => await context
        .entrypoint(connectRef.project.destroy).call({ params: { id }, timeout }),
      // Only the fields named cross the wire: the body is a closed shape.
      stop: async (id: string, args: AgentStopArgs): Promise<ConnectAgentLock> => await context
        .entrypoint(connectRef.project.stop).call({
          params: { id },
          body: {
            ...(args.scope != null ? { scope: args.scope } : {}),
            ...(args.storyId != null ? { storyId: args.storyId } : {}),
            ...(args.confirm != null ? { confirm: args.confirm } : {}),
          },
          timeout,
        }),
      steer: async (id: string, args: AgentSteerArgs) => await context
        .entrypoint(connectRef.project.steer).call({ params: { id }, body: { prompt: args.prompt }, timeout }),
      steerWithMaterials: async (id: string, body: ConnectSteerWithMaterialsBody) => await context
        .entrypoint(connectRef.project.steerWithMaterials).call({
          params: { id }, body: { prompt: body.prompt, batch: body.batch }, timeout,
        }),
      batch: {
        start: async (id: string, args: WorkcardBatchStartArgs): Promise<WorkcardBatchView> => await context
          .entrypoint(connectRef.project.batch.start).call({
            params: { id }, body: args.stories != null ? { stories: args.stories } : {}, timeout,
          }),
        // No batch ever ran: the platform answers `null`, and an empty body reads the same.
        get: async (id: string): Promise<WorkcardBatchView | null> => (await context
          .entrypoint(connectRef.project.batch.get).call({ params: { id }, timeout })) ?? null,
        cancel: async (id: string): Promise<WorkcardBatchView> => await context
          .entrypoint(connectRef.project.batch.cancel).call({ params: { id }, timeout }),
      },
      activity: async (id: string, query?: ConnectActivityQuery) => await context
        .entrypoint(connectRef.project.activity).call({ params: { id }, query: feedQueryOf(query), timeout: feedTimeout(query) }),
      llm: async (id: string): Promise<ConnectProjectSettings> => await context
        .entrypoint(connectRef.project.llm.get).call({ params: { id }, timeout }),
      // `null` crosses as `null`: it is the value that unsets the override, not an omission.
      setLlm: async (id: string, llmMode: ConnectLlm | null): Promise<ConnectProjectSettings> => await context
        .entrypoint(connectRef.project.llm.set).call({ params: { id }, body: { llmMode }, timeout }),
      apps: async (id: string): Promise<ConnectAppsView> => await context
        .entrypoint(connectRef.project.apps).call({ params: { id }, timeout }),
    },

    projectBranding: async (id: string, scope?: ConnectConfigScope): Promise<ConnectProjectBranding> => await context
      .entrypoint(connectRef.project.branding.get).call({ params: { id }, query: scopeOf(scope), timeout }),
    // Only the fields the caller named cross the wire: the platform merges the patch over what it
    // stores, so a key sent empty would be a change rather than an omission.
    saveProjectBranding: async (id: string, patch: ConnectProjectBrandingSave, scope?: ConnectConfigScope): Promise<ConnectProjectBranding> =>
      await context.entrypoint(connectRef.project.branding.save).call({
        params: { id }, query: scopeOf(scope), body: patch, timeout,
      }),
    setPlatformCredit: async (id: string, hidden: boolean, scope?: ConnectConfigScope): Promise<ConnectProjectBranding> =>
      await context.entrypoint(connectRef.project.branding.credit).call({
        params: { id }, query: scopeOf(scope), body: { hideCredit: hidden }, timeout,
      }),
    copyOrganizationBranding: async (id: string, scope?: ConnectConfigScope): Promise<ConnectProjectBranding> => await context
      .entrypoint(connectRef.project.branding.copyDefaults).call({ params: { id }, query: scopeOf(scope), timeout }),

    config: {
      get: async (id: string, scope?: ConnectConfigScope) => await context
        .entrypoint(connectRef.config.get).call({ params: { id }, query: scopeOf(scope), timeout }),
      save: async (id: string, body: ConnectConfigSaveBody, scope?: ConnectConfigScope) => await context
        .entrypoint(connectRef.config.save).call({ params: { id }, query: scopeOf(scope), body, timeout }),
      recollect: async (id: string) => await context
        .entrypoint(connectRef.config.recollect).call({ params: { id }, timeout }),
    },

    account: {
      blueprints: async () => await context.entrypoint(connectRef.account.blueprints).call({ timeout }),
      branding: {
        get: async () => await context.entrypoint(connectRef.account.branding.get).call({ timeout }),
        save: async (patch: ConnectOrganizationBrandingSave) => await context
          .entrypoint(connectRef.account.branding.save).call({ body: patch, timeout }),
        backfill: async () => await context.entrypoint(connectRef.account.branding.backfill).call({ timeout }),
      },
      llm: {
        get: async () => await context.entrypoint(connectRef.account.llm.get).call({ timeout }),
        set: async (llmMode: ConnectLlm) => await context
          .entrypoint(connectRef.account.llm.set).call({ body: { llmMode }, timeout }),
      },
      tokens: {
        list: async () => await context.entrypoint(connectRef.account.tokens.list).call({ timeout }),
        revoke: async (id: string) => await context
          .entrypoint(connectRef.account.tokens.revoke).call({ params: { id }, timeout }),
      },
      privacy: {
        status: async () => await context.entrypoint(connectRef.account.privacy.status).call({ timeout }),
        withdraw: async (keys: string[]) => await context
          .entrypoint(connectRef.account.privacy.withdraw).call({ body: { keys }, timeout }),
      },
      intent: {
        pickup: async (ref: string) => await context
          .entrypoint(connectRef.account.intent.pickup).call({ body: { ref }, timeout }),
      },
      notifications: async (query?: ConnectFeedQuery) => await context
        .entrypoint(connectRef.account.notifications).call({ query: feedQueryOf(query), timeout: feedTimeout(query) }),
    },

    story: {
      status: async (id: string, workcardId: string): Promise<ConnectStoryStatus> => await context
        .entrypoint(connectRef.story.status).call({ params: { id, storyId: workcardId }, timeout }),
    },

    records: {
      list: async (id: string, kind?: RecordKind): Promise<ConnectRecordsView> => await context
        .entrypoint(connectRef.records.list).call({ params: { id }, ...(kind != null ? { query: { kind } } : {}), timeout }),
      get: async (id: string, kind: RecordKind, key: string): Promise<ConnectRecordView> => await context
        .entrypoint(connectRef.records.get).call({ params: { id, kind, key }, timeout }),
      save: async (id: string, kind: RecordKind, key: string, body: ConnectRecordSaveBody): Promise<ConnectRecordSaved> => await context
        .entrypoint(connectRef.records.save).call({
          params: { id, kind, key }, body: { record: body.record, expect: body.expect }, timeout,
        }),
      remove: async (id: string, kind: RecordKind, key: string): Promise<ConnectRecordRemoved> => await context
        .entrypoint(connectRef.records.remove).call({ params: { id, kind, key }, timeout }),
    },

    cards: {
      status: async (id: string, cardId: string): Promise<ConnectCardStatus> => await context
        .entrypoint(connectRef.cards.status).call({ params: { id, cardId }, timeout }),
      // Only the fields named cross the wire: the body is a closed shape.
      together: async (id: string, body: ConnectCardsTogetherBody): Promise<ConnectCardsTogetherView> => await context
        .entrypoint(connectRef.cards.together).call({
          params: { id },
          body: {
            cards: body.cards,
            ...(body.start != null ? { start: body.start } : {}),
            ...(body.title != null ? { title: body.title } : {}),
            ...(body.key != null ? { key: body.key } : {}),
          },
          timeout,
        }),
      plan: async (id: string): Promise<ConnectCardsPlanView> => await context
        .entrypoint(connectRef.cards.plan).call({ params: { id }, timeout }),
      runAll: async (id: string, body: ConnectCardsRunAllBody): Promise<WorkcardBatchView> => await context
        .entrypoint(connectRef.cards.runAll).call({ params: { id }, body: { assignment: body.assignment }, timeout }),
      rerun: async (id: string, body: ConnectCardsRerunBody): Promise<ConnectCardsRerunView> => await context
        .entrypoint(connectRef.cards.rerun).call({ params: { id }, body: { card: body.card, scope: body.scope }, timeout }),
      repair: async (id: string, body: ConnectCardsRepairBody): Promise<ConnectCardsRepairView> => await context
        .entrypoint(connectRef.cards.repair).call({ params: { id }, body: { card: body.card }, timeout }),
      developOnly: async (id: string, body: ConnectCardsDevelopOnlyBody): Promise<ConnectCardsDevelopOnlyView> => await context
        .entrypoint(connectRef.cards.developOnly).call({ params: { id }, body: { card: body.card }, timeout }),
      flow: async (id: string, cardId: string): Promise<ConnectCardFlow> => await context
        .entrypoint(connectRef.cards.flow).call({ params: { id, cardId }, timeout }),
      materials: {
        get: async (id: string, cardId: string): Promise<ConnectCardMaterials> => await context
          .entrypoint(connectRef.cards.materials.get).call({ params: { id, cardId }, timeout }),
        read: async (id: string, cardId: string, path: string) => await context
          .entrypoint(connectRef.cards.materials.read).call({ params: { id, cardId }, query: { path }, timeout }),
      },
      references: async (id: string, cardId: string, body: ConnectCardReferencesBody): Promise<ConnectCardMaterials> => await context
        .entrypoint(connectRef.cards.references).call({
          params: { id, cardId }, body: { readReferences: body.readReferences }, timeout,
        }),
    },

    materials: {
      // Only what was named crosses the wire: the body is a closed shape.
      create: async body => await context.entrypoint(connectRef.project.createWithMaterials).call({
        body: {
          prompt: body.prompt,
          materials: { files: body.materials.files, bytes: body.materials.bytes },
          ...(body.target != null ? { target: body.target } : {}),
          ...(body.sessionId != null ? { sessionId: body.sessionId } : {}),
        },
        timeout,
      }),
      // Prechecked against the session's own policy (one `state` read), then each file streamed.
      upload: async (id, inputs, options = {}) => await uploads.upload(id, inputs, uploadOptionsOf(options)),
      remove: async (id, file) => await context.entrypoint(connectRef.project.materials.remove).call({
        params: { id, file }, timeout,
      }),
      seal: async id => await context.entrypoint(connectRef.project.materials.seal).call({ params: { id }, timeout }),
      draft: async (id, force) => await context.entrypoint(connectRef.project.materials.draft).call({
        params: { id }, body: force === true ? { force: true } : {}, timeout,
      }),
      catalogue: async id => await context.entrypoint(connectRef.project.materials.catalogue).call({ params: { id }, timeout }),
      read: async (id, path) => await context.entrypoint(connectRef.project.materials.read).call({
        params: { id }, query: { path }, timeout,
      }),
    },

    batches: {
      // Only what was named crosses the wire: the body is a closed shape.
      open: async (id: string, body: ConnectBatchOpenBody): Promise<MaterialsBatchView> => await context
        .entrypoint(connectRef.project.batches.open).call({
          params: { id },
          body: {
            kind: body.kind,
            ...(body.card != null ? { card: body.card } : {}),
            ...(body.readReferences != null ? { readReferences: body.readReferences } : {}),
          },
          timeout,
        }),
      state: async (id: string) => await context.entrypoint(connectRef.project.batches.state).call({ params: { id }, timeout }),
      // Prechecked against the batch session's own policy (one `state` read), then each file streamed.
      upload: async (id, inputs, options = {}) => await batchUploads.upload(id, inputs, uploadOptionsOf(options)),
      remove: async (id: string, file: string) => await context.entrypoint(connectRef.project.batches.remove).call({
        params: { id, file }, timeout,
      }),
      seal: async (id: string) => await context.entrypoint(connectRef.project.batches.seal).call({ params: { id }, timeout }),
      view: async (id: string): Promise<MaterialsBatchView> => await context
        .entrypoint(connectRef.project.batches.view).call({ params: { id }, timeout }),
    },

    planning: planningContextOf(context).facade({}),

    files: {
      list: async (id: string) => await context.entrypoint(connectRef.files.list).call({
        params: { id }, timeout,
      }),
      get: async (id: string, path: string): Promise<ConnectFileContent> => await context
        .entrypoint(connectRef.files.get).call({ params: { id }, query: { path }, timeout }),
      save: async (id: string, path: string, content: string): Promise<ConnectFileWritten> => await context
        .entrypoint(connectRef.files.save).call({ params: { id }, body: { path, content }, timeout }),
      remove: async (id: string, path: string): Promise<ConnectFileWritten> => await context
        .entrypoint(connectRef.files.remove).call({ params: { id }, query: { path }, timeout }),
      write: async (id: string, path: string, content: string): Promise<ConnectFileOperation> => await context
        .entrypoint(connectRef.files.write).call({ params: { id }, body: { path, content }, timeout }),
      removal: async (id: string, path: string): Promise<ConnectFileOperation> => await context
        .entrypoint(connectRef.files.removal).call({ params: { id }, body: { path }, timeout }),
      // A held read is bounded by its own hold plus the round trip — never the whole tool deadline, so the
      // tool that follows an operation can plan each read to end inside its answer bound. The query is a
      // closed shape: `wait` crosses only when given.
      operation: async (id: string, operation: string, query?: ConnectFileOperationQuery): Promise<ConnectFileOperation> => await context
        .entrypoint(connectRef.files.operation).call({
          params: { id, operation },
          query: query?.wait != null ? { wait: query.wait } : {},
          timeout: (query?.wait ?? 0) * 1000 + FILE_OPERATION_HOP_MARGIN_MS,
        }),
      // Only the category the caller named crosses the wire: the query is a closed shape.
      meta: async (id: string, query: ConnectFileMetaQuery): Promise<string[]> => await context
        .entrypoint(connectRef.files.meta).call({
          params: { id },
          query: { kind: query.kind, ...(query.category != null ? { category: query.category } : {}) },
          timeout,
        }),
      changes: async (id: string, query?: ConnectFeedQuery) => await context
        .entrypoint(connectRef.files.changes).call({ params: { id }, query: feedQueryOf(query), timeout: feedTimeout(query) }),
    },

    sandbox: {
      run: async (id: string): Promise<ConnectSlotView> => await context
        .entrypoint(connectRef.sandbox.run).call({ params: { id }, timeout }),
      restart: async (id: string): Promise<ConnectSlotView> => await context
        .entrypoint(connectRef.sandbox.restart).call({ params: { id }, timeout }),
      stop: async (id: string): Promise<ConnectSlotView> => await context
        .entrypoint(connectRef.sandbox.stop).call({ params: { id }, timeout }),
      rebuild: async (id: string): Promise<ConnectSlotView> => await context
        .entrypoint(connectRef.sandbox.rebuild).call({ params: { id }, timeout }),
      // Only the sides named cross the wire: the body is a closed shape, and empty means the server.
      restartApp: async (id: string, app: string, args: ConnectAppRestartBody = {}): Promise<ConnectAppsView> => await context
        .entrypoint(connectRef.sandbox.restartApp).call({
          params: { id, app },
          body: {
            ...(args.api != null ? { api: args.api } : {}),
            ...(args.web != null ? { web: args.web } : {}),
          },
          timeout,
        }),
    },

    apps: {
      add: async (id: string, body: ConnectAppAddBody): Promise<ConnectAppsChangeView> => await context
        .entrypoint(connectRef.apps.add).call({
          params: { id },
          body: {
            name: body.name,
            ...(body.mount != null ? { mount: body.mount } : {}),
            ...(body.areas != null ? { areas: [...body.areas] } : {}),
            ...(body.newArea != null ? { newArea: areaOf(body.newArea) } : {}),
          },
          timeout: appsTimeout,
        }),
      addArea: async (id: string, body: ConnectAreaAddBody): Promise<ConnectAppsChangeView> => await context
        .entrypoint(connectRef.apps.addArea).call({
          params: { id }, body: { ...areaOf(body), ...(body.app != null ? { app: body.app } : {}) }, timeout: appsTimeout,
        }),
      bindArea: async (id: string, body: ConnectAreaBindBody): Promise<ConnectAppsChangeView> => await context
        .entrypoint(connectRef.apps.bindArea).call({
          params: { id }, body: { area: body.area, app: body.app }, timeout: appsTimeout,
        }),
    },

    slot: {
      list: async (): Promise<ConnectSlotView[]> => await context.entrypoint(connectRef.slot.list).call({ timeout }),
    },

    // A platform older than the route answers 404: it cannot say, which is not a failure.
    client: async (): Promise<ConnectClientView | null> => {
      try {
        return (await context.entrypoint(connectRef.client.identify).call({ timeout })) ?? null
      } catch (e) {
        if (apiStatusHelper.httpStatusOf(e) === NOT_FOUND) return null
        throw e
      }
    },

    git: {
      status: async (id: string) => await context.entrypoint(connectRef.git.status).call({ params: { id }, timeout }),
      log: async (id: string) => await context.entrypoint(connectRef.git.log).call({ params: { id }, timeout }),
      commit: async (id: string, message: string) => await context
        .entrypoint(connectRef.git.commit).call({ params: { id }, body: { message }, timeout }),
      discard: async (id: string) => await context.entrypoint(connectRef.git.discard).call({ params: { id }, timeout }),
      revert: async (id: string, hash: string) => await context
        .entrypoint(connectRef.git.revert).call({ params: { id }, body: { hash }, timeout }),
    },

    github: {
      authorize: async (id: string) => await context
        .entrypoint(connectRef.github.authorize).call({ params: { id }, timeout }),
      publish: async (id: string, body) => await context
        .entrypoint(connectRef.github.publish).call({ params: { id }, body, timeout }),
      push: async (id: string) => await context.entrypoint(connectRef.github.push).call({ params: { id }, timeout }),
      pull: async (id: string) => await context.entrypoint(connectRef.github.pull).call({ params: { id }, timeout }),
      disconnect: async (id: string) => await context
        .entrypoint(connectRef.github.disconnect).call({ params: { id }, timeout }),
      // Only the fields named cross the wire: the queries are closed shapes.
      repos: async (id: string, query) => await context.entrypoint(connectRef.github.repos).call({
        params: { id },
        query: {
          ...(query?.page != null ? { page: query.page } : {}),
          ...(query?.search != null ? { search: query.search } : {}),
        },
        timeout,
      }),
      branches: async (id: string, query) => await context.entrypoint(connectRef.github.branches).call({
        params: { id },
        query: { owner: query.owner, repo: query.repo, ...(query.page != null ? { page: query.page } : {}) },
        timeout,
      }),
      link: async (id: string, body) => await context
        .entrypoint(connectRef.github.link).call({ params: { id }, body, timeout }),
    },

    production: {
      status: async (id: string) => await context.entrypoint(connectRef.production.status).call({ params: { id }, timeout }),
      publish: async (id: string) => await context.entrypoint(connectRef.production.publish).call({ params: { id }, timeout }),
      restart: async (id: string) => await context.entrypoint(connectRef.production.restart).call({ params: { id }, timeout }),
      stop: async (id: string) => await context.entrypoint(connectRef.production.stop).call({ params: { id }, timeout }),
      domain: {
        attach: async (id: string, domain: string) => await context
          .entrypoint(connectRef.production.domain.attach).call({ params: { id }, body: { domain }, timeout }),
        verify: async (id: string) => await context
          .entrypoint(connectRef.production.domain.verify).call({ params: { id }, timeout }),
        detach: async (id: string) => await context
          .entrypoint(connectRef.production.domain.detach).call({ params: { id }, timeout }),
      },
      auth: async (id: string) => await context.entrypoint(connectRef.production.auth.get).call({ params: { id }, timeout }),
      setRedirects: async (id: string, redirects: string[]) => await context
        .entrypoint(connectRef.production.auth.redirects).call({ params: { id }, body: { redirects }, timeout }),
    },

    // The generated app's sign-in. A read's scope rides in the query, a write's in its body.
    iam: {
      organizationUsers: async () => await context.entrypoint(connectRef.account.iam.users).call({ timeout }),
      permissions: async (id: string, scope) => await context
        .entrypoint(connectRef.iam.permissions).call({ params: { id }, query: scopeOf(scope), timeout }),
      setDefault: async (id: string, body) => await context
        .entrypoint(connectRef.iam.defaultUpdate).call({ params: { id }, body, timeout }),
      grants: {
        list: async (id: string, query) => await context
          .entrypoint(connectRef.iam.grants.list).call({ params: { id }, query: query ?? {}, timeout }),
        assign: async (id: string, body) => await context
          .entrypoint(connectRef.iam.grants.assign).call({ params: { id }, body, timeout }),
        revoke: async (id: string, body) => {
          await context.entrypoint(connectRef.iam.grants.revoke).call({ params: { id }, body, timeout })
        },
      },
      users: {
        list: async (id: string, scope) => await context
          .entrypoint(connectRef.iam.users.list).call({ params: { id }, query: scopeOf(scope), timeout }),
        invite: async (id: string, body) => await context
          .entrypoint(connectRef.iam.users.invite).call({ params: { id }, body, timeout }),
        update: async (id: string, profileId: string, body) => await context
          .entrypoint(connectRef.iam.users.update).call({ params: { id, profileId }, body, timeout }),
        remove: async (id: string, profileId: string, scope) => {
          await context.entrypoint(connectRef.iam.users.remove).call({ params: { id, profileId }, body: scopeOf(scope), timeout })
        },
      },
      organizations: {
        list: async (id: string, scope) => await context
          .entrypoint(connectRef.iam.organizations.list).call({ params: { id }, query: scopeOf(scope), timeout }),
        update: async (id: string, entitySlug: string, body) => await context
          .entrypoint(connectRef.iam.organizations.update).call({ params: { id, entitySlug }, body, timeout }),
        members: async (id: string, entitySlug: string, scope) => await context
          .entrypoint(connectRef.iam.organizations.members).call({ params: { id, entitySlug }, query: scopeOf(scope), timeout }),
        addMember: async (id: string, entitySlug: string, body) => await context
          .entrypoint(connectRef.iam.organizations.addMember).call({ params: { id, entitySlug }, body, timeout }),
        updateMember: async (id: string, entitySlug: string, profileId: string, body) => await context
          .entrypoint(connectRef.iam.organizations.updateMember).call({ params: { id, entitySlug, profileId }, body, timeout }),
        removeMember: async (id: string, entitySlug: string, profileId: string, scope) => {
          await context.entrypoint(connectRef.iam.organizations.removeMember)
            .call({ params: { id, entitySlug, profileId }, body: scopeOf(scope), timeout })
        },
      },
      groups: {
        list: async (id: string, entitySlug: string, scope) => await context
          .entrypoint(connectRef.iam.groups.list).call({ params: { id, entitySlug }, query: scopeOf(scope), timeout }),
        ensure: async (id: string, entitySlug: string, body) => await context
          .entrypoint(connectRef.iam.groups.ensure).call({ params: { id, entitySlug }, body, timeout }),
        update: async (id: string, entitySlug: string, group: string, body) => await context
          .entrypoint(connectRef.iam.groups.update).call({ params: { id, entitySlug, group }, body, timeout }),
        remove: async (id: string, entitySlug: string, group: string, scope) => {
          await context.entrypoint(connectRef.iam.groups.remove)
            .call({ params: { id, entitySlug, group }, body: scopeOf(scope), timeout })
        },
        members: async (id: string, entitySlug: string, group: string, scope) => await context
          .entrypoint(connectRef.iam.groups.members).call({ params: { id, entitySlug, group }, query: scopeOf(scope), timeout }),
        addMembers: async (id: string, entitySlug: string, group: string, profileIds: string[], scope) => {
          await context.entrypoint(connectRef.iam.groups.addMembers)
            .call({ params: { id, entitySlug, group }, body: { profileIds, ...scopeOf(scope) }, timeout })
        },
        removeMembers: async (id: string, entitySlug: string, group: string, profileIds: string[], scope) => {
          await context.entrypoint(connectRef.iam.groups.removeMembers)
            .call({ params: { id, entitySlug, group }, body: { profileIds, ...scopeOf(scope) }, timeout })
        },
      },
    },

    pipeline: {
      // A child run's id holds a `/`; the edge redirects an encoded slash, so it travels as `%2F`
      // (encoded once more by the path), which the platform reads back as `/`.
      state: async (id: string, runId: string): Promise<ConnectPipelineState> => await context
        .entrypoint(connectRef.pipeline.state).call({ params: { id, runId: runId.replaceAll('/', '%2F') }, timeout }),
      resume: async (id: string, runId: string, args) =>
        await context.entrypoint(connectRef.pipeline.resume).call({
          params: { id, runId: runId.replaceAll('/', '%2F') }, body: args ?? {}, timeout,
        }),
    },

    convert: {
      create: async (args: ConnectConvertCreateBody) =>
        await context.entrypoint(connectRef.convert.create).call({
          body: args, timeout,
        }),
      createWithChoice: async (args: ConnectConvertCreateWithChoiceBody): Promise<ConversionStatusView> => {
        const { stack: _stack, blueprint: _case, case: _category, botPlatforms: _platforms, tenancy: _tenancy, ...body } = args

        return await context.entrypoint(connectRef.convert.createWithChoice).call({
          body: { ...body, ...choiceOf(args) }, timeout,
        })
      },
      check: async (id: string): Promise<ConvertCheck> => await context
        .entrypoint(connectRef.convert.check).call({ params: { id }, timeout }),
      start: async (id: string, body?: ConnectConvertStartBody): Promise<ConversionStatusView> => await context
        .entrypoint(connectRef.convert.start).call({ params: { id }, body: body ?? {}, timeout }),
      proceed: async (id: string, body: ConnectConvertProceedBody) =>
        await context.entrypoint(connectRef.convert.proceed).call({
          params: { id }, body, timeout,
        }),
      status: async (id: string): Promise<ConversionStatusView> => await context
        .entrypoint(connectRef.convert.status).call({ params: { id }, timeout }),
      purge: async (id: string): Promise<ConversionStatusView> => await context
        .entrypoint(connectRef.convert.purge).call({ params: { id }, timeout }),
    },

    inquiry: {
      answer: async (id: string, inquiryId: string, answer: InquiryAnswerPayload) =>
        // The id travels twice on purpose: in the path, which is what the route addresses, and in
        // the body, which is what the platform validates the answer against.
        await context.entrypoint(connectRef.inquiry.answer).call({
          params: { id, inquiryId }, body: { ...answer, inquiryId }, timeout,
        }),
    },
  }
}

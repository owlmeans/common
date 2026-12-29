import { describe, expect, test } from 'bun:test'
import Ajv from 'ajv'
import { aliasOf, protocols } from '@owlmeans/entrypoint'
import { DEFAULT_GUARD } from '@owlmeans/auth-common'
import { RouteMethod, RouteProtocols } from '@owlmeans/route'
import {
  connect, CONNECT_BRANDING_GOOGLE_TAG_MAX, CONNECT_CALL_ACCEPT_MS, CONNECT_CALL_COLLECT_WAIT_SEC,
  CONNECT_CALL_HEADER, CONNECT_CALL_LOST_MS, CONNECT_CONFIG_SAVE_MAX, CONNECT_FILE_PATH_MAX, CONNECT_PRIVACY_KEYS_MAX,
  CONNECT_REDIRECTS_MAX, CONNECT_TOKEN_ID_MAX, ConnectCallState, ConnectPaidGate,
  CONNECT_FEED_LIMIT_MAX, CONNECT_FEED_START, CONNECT_FEED_WAIT_MAX_SEC, ConnectFeedDetail, ConnectFeedKind,
  CONNECT_CARDS_TOGETHER_MAX, CONNECT_PROPOSAL_ITEMS_MAX,
  CONNECT_FILE_OPERATION_MAX, CONNECT_FILE_OPERATION_WAIT_SEC, FileOperationKind, FileWriteBuild, FileWriteState,
} from '../src/connect/consts.js'
import {
  ConnectAccessTokenParamsSchema, ConnectIntentPickupBodySchema, ConnectLlmBodySchema, ConnectPrivacyWithdrawBodySchema,
  ConnectProjectLlmBodySchema, ConnectBrandingCreditBodySchema, ConnectCallCollectParamsSchema, ConnectCallCollectQuerySchema, ConnectConfigSaveBodySchema,
  ConnectOrganizationBrandingSaveSchema, ConnectScopeQuerySchema, ConnectCallPendingSchema, ConnectCallResultSchema,
  ConnectConvertProceedBodySchema, ConnectCreateBodySchema, ConnectFileMetaQuerySchema, ConnectFileQuerySchema,
  ConnectFileSaveBodySchema, ConnectGitCommitBodySchema, ConnectGitRevertBodySchema, ConnectGithubBranchQuerySchema,
  ConnectGithubLinkBodySchema, ConnectGithubPublishBodySchema, ConnectGithubRepoQuerySchema, ConnectKitApplyBodySchema,
  ConnectProductionDomainBodySchema, ConnectProductionRedirectsBodySchema, ConnectKitApplyResultSchema, ConnectKitDescribeSchema, ConnectProjectBrandingSaveSchema,
  PlanningKitViewSchema, ConnectActivityQuerySchema, ConnectFeedQuerySchema, ConnectAppParamsSchema, ConnectAppAddBodySchema, ConnectAreaAddBodySchema, ConnectAreaBindBodySchema,
  ConnectAppRestartBodySchema, ConnectCardParamsSchema, ConnectCardsDevelopOnlyBodySchema, ConnectCardsRepairBodySchema, ConnectCardsRerunBodySchema,
  ConnectCardsRunAllBodySchema,
  ConnectCardsTogetherBodySchema, ConnectProposalParamsSchema, ConnectProposalsAcceptBodySchema,
  ConnectFileOperationParamsSchema, ConnectFileOperationQuerySchema, ConnectFileOperationSchema,
  ConnectRecordParamsSchema, ConnectRecordSaveBodySchema, ConnectRecordsQuerySchema,
} from '../src/connect/schemas.js'
import { RecordKind } from '../src/records/consts.js'
import { WorkRerunScope } from '../src/planning/consts.js'
import { connectProtocols } from '../src/connect/entrypoints.js'
import { AGENT_STEER_PROMPT_MAX, AgentStopScope, WORKCARD_BATCH_MAX } from '../src/batch/consts.js'
import { AgentSteerArgsSchema, AgentStopArgsSchema, WorkcardBatchStartArgsSchema } from '../src/batch/schemas.js'
import { connectRef } from '../src/connect/references.js'

describe('@owlmeans/viable-common — connector protocol tree', () => {
  const tree = connectProtocols({ guard: DEFAULT_GUARD })

  test('exports named immutable declarations and a complete flat materialization view', () => {
    expect(tree.base.alias).toBe(connect.base)
    expect(tree.session.open.alias).toBe(connect.session.open)
    expect(tree.story.status.alias).toBe(connect.story.status)
    expect(tree.convert.proceed.alias).toBe(connect.convert.proceed)
    expect(tree.inquiry.answer.alias).toBe(connect.inquiry.answer)
    expect(tree.files.list.alias).toBe(connect.files.list)
    expect(tree.account.base.alias).toBe(connect.account.base)
    expect(tree.project.destroy.alias).toBe(connect.project.destroy)
    expect(tree.files.save.alias).toBe(connect.files.save)
    expect(tree.sandbox.run.alias).toBe(connect.sandbox.run)
    expect(tree.slot.list.alias).toBe(connect.slot.list)
    expect(tree.config.get.alias).toBe(connect.config.get)
    expect(tree.account.branding.save.alias).toBe(connect.account.branding.save)
    expect(tree.account.llm.set.alias).toBe(connect.account.llm.set)
    expect(tree.account.tokens.revoke.alias).toBe(connect.account.tokens.revoke)
    expect(tree.account.privacy.withdraw.alias).toBe(connect.account.privacy.withdraw)
    expect(tree.account.intent.pickup.alias).toBe(connect.account.intent.pickup)
    expect(tree.project.llm.set.alias).toBe(connect.project.llm.set)
    expect(tree.git.status.alias).toBe(connect.git.status)
    expect(tree.github.authorize.alias).toBe(connect.github.authorize)
    expect(tree.production.publish.alias).toBe(connect.production.publish)
    expect(tree.production.auth.get.alias).toBe(connect.production.auth.get)
    expect(tree.iam.grants.assign.alias).toBe(connect.iam.grants.assign)
    expect(tree.account.iam.users.alias).toBe(connect.account.iam.users)
    expect(tree.account.blueprints.alias).toBe(connect.account.blueprints)
    expect(tree.project.stop.alias).toBe(connect.project.stop)
    expect(tree.project.steer.alias).toBe(connect.project.steer)
    expect(tree.project.batch.start.alias).toBe(connect.project.batch.start)
    expect(tree.client.identify.alias).toBe(connect.client.identify)
    expect(tree.project.createWithMaterials.alias).toBe(connect.project.createWithMaterials)
    expect(tree.project.createWithReferences.alias).toBe(connect.project.createWithReferences)
    expect(tree.project.confirmWithReferences.alias).toBe(connect.project.confirmWithReferences)
    expect(tree.project.materials.file.alias).toBe(connect.project.materials.file)
    expect(tree.project.request.alias).toBe(connect.project.request)
    expect(tree.cards.status.alias).toBe(connect.cards.status)
    expect(tree.cards.together.alias).toBe(connect.cards.together)
    expect(tree.cards.plan.alias).toBe(connect.cards.plan)
    expect(tree.cards.runAll.alias).toBe(connect.cards.runAll)
    expect(tree.cards.rerun.alias).toBe(connect.cards.rerun)
    expect(tree.cards.repair.alias).toBe(connect.cards.repair)
    expect(tree.cards.developOnly.alias).toBe(connect.cards.developOnly)
    expect(tree.project.proposals.list.alias).toBe(connect.project.proposals.list)
    expect(tree.project.proposals.accept.alias).toBe(connect.project.proposals.accept)
    expect(tree.project.proposals.dismiss.alias).toBe(connect.project.proposals.dismiss)
    expect(tree.project.createWithChoice.alias).toBe(connect.project.createWithChoice)
    expect(tree.project.structure.get.alias).toBe(connect.project.structure.get)
    expect(tree.project.structure.submit.alias).toBe(connect.project.structure.submit)
    expect(tree.project.structure.accept.alias).toBe(connect.project.structure.accept)
    expect(tree.convert.createWithChoice.alias).toBe(connect.convert.createWithChoice)
    expect(tree.project.batches.open.alias).toBe(connect.project.batches.open)
    expect(tree.project.batches.view.alias).toBe(connect.project.batches.view)
    expect(tree.project.requestWithMaterials.alias).toBe(connect.project.requestWithMaterials)
    expect(tree.project.steerWithMaterials.alias).toBe(connect.project.steerWithMaterials)
    expect(tree.cards.materials.get.alias).toBe(connect.cards.materials.get)
    expect(tree.cards.materials.read.alias).toBe(connect.cards.materials.read)
    expect(tree.cards.references.alias).toBe(connect.cards.references)
    expect(protocols(tree)).toHaveLength(166)
    expect(new Set(protocols(tree).map(protocol => protocol.alias)).size).toBe(protocols(tree).length)
  })

  test('declares exactly the routes a connector calls — every alias, reference and path, and no socket', () => {
    const declared = protocols(tree)
    const addresses = declared.filter(protocol => protocol.route.route.method != null)
      .map(protocol => `${protocol.route.route.method!.toUpperCase()} ${protocol.route.route.path}`).sort()

    expect(addresses).toEqual([
      'DELETE /:id/file/:file', 'DELETE /:id/file/:file', 'DELETE /project/:id', 'DELETE /project/:id/files/content',
      'DELETE /project/:id/records/:kind/:key',
      'GET /:id', 'GET /:id', 'GET /:id/catalogue', 'GET /:id/content', 'GET /:id/view', 'GET /access-tokens', 'GET /blueprints', 'GET /branding', 'GET /call/:callId', 'GET /client', 'GET /convert/:id', 'GET /convert/:id/check',
      'GET /iam/users', 'GET /llm', 'GET /notifications', 'GET /pipeline/:id/:runId',
      'GET /privacy', 'GET /project', 'GET /project/:id/activity', 'GET /project/:id/apps', 'GET /project/:id/batch',
      'GET /project/:id/branding', 'GET /project/:id/cards/:cardId/flow', 'GET /project/:id/cards/:cardId/materials', 'GET /project/:id/cards/:cardId/materials/content',
      'GET /project/:id/cards/:cardId/status', 'GET /project/:id/cards/plan', 'GET /project/:id/config', 'GET /project/:id/files', 'GET /project/:id/files/changes',
      'GET /project/:id/files/content',
      'GET /project/:id/files/meta', 'GET /project/:id/files/operation/:operation', 'GET /project/:id/git', 'GET /project/:id/git/log', 'GET /project/:id/github/branches',
      'GET /project/:id/github/repos', 'GET /project/:id/iam/grants', 'GET /project/:id/iam/organizations',
      'GET /project/:id/iam/organizations/:entitySlug/groups', 'GET /project/:id/iam/organizations/:entitySlug/groups/:group/members',
      'GET /project/:id/iam/organizations/:entitySlug/members', 'GET /project/:id/iam/permissions', 'GET /project/:id/iam/users',
      'GET /project/:id/kits', 'GET /project/:id/llm', 'GET /project/:id/production',
      'GET /project/:id/production/auth', 'GET /project/:id/proposals', 'GET /project/:id/records', 'GET /project/:id/records/:kind/:key', 'GET /project/:id/status',
      'GET /project/:id/story/:storyId/status', 'GET /project/:id/structure', 'GET /session/:sessionId/ops', 'GET /slot',
      'POST /:id/draft', 'POST /:id/seal', 'POST /:id/seal',
      'POST /access-tokens/:id/revoke', 'POST /branding', 'POST /branding/backfill',
      'POST /convert', 'POST /convert/:id/proceed', 'POST /convert/:id/purge', 'POST /convert/:id/start', 'POST /convert/with-choice',
      'POST /intent/pickup', 'POST /llm',
      'POST /pipeline/:id/:runId/resume', 'POST /privacy/withdraw', 'POST /project', 'POST /project/:id/apps/add',
      'POST /project/:id/apps/areas/add', 'POST /project/:id/apps/areas/bind', 'POST /project/:id/batch',
      'POST /project/:id/batch/cancel', 'POST /project/:id/batches', 'POST /project/:id/branding',
      'POST /project/:id/branding/copy-defaults', 'POST /project/:id/branding/credit',
      'POST /project/:id/cards/:cardId/references',
      'POST /project/:id/cards/develop-only',
      'POST /project/:id/cards/repair', 'POST /project/:id/cards/rerun', 'POST /project/:id/cards/run-all', 'POST /project/:id/cards/together',
      'POST /project/:id/config', 'POST /project/:id/config/recollect', 'POST /project/:id/confirm', 'POST /project/:id/confirm-implementation',
      'POST /project/:id/confirm-with-references',
      'POST /project/:id/files/content', 'POST /project/:id/files/removal', 'POST /project/:id/files/write',
      'POST /project/:id/git/commit', 'POST /project/:id/git/discard', 'POST /project/:id/git/revert',
      'POST /project/:id/github/authorize', 'POST /project/:id/github/disconnect', 'POST /project/:id/github/link',
      'POST /project/:id/github/publish', 'POST /project/:id/github/pull', 'POST /project/:id/github/push',
      'POST /project/:id/iam/grants', 'POST /project/:id/iam/grants/revoke',
      'POST /project/:id/iam/organizations/:entitySlug', 'POST /project/:id/iam/organizations/:entitySlug/groups',
      'POST /project/:id/iam/organizations/:entitySlug/groups/:group',
      'POST /project/:id/iam/organizations/:entitySlug/groups/:group/members',
      'POST /project/:id/iam/organizations/:entitySlug/groups/:group/members/remove',
      'POST /project/:id/iam/organizations/:entitySlug/groups/:group/remove',
      'POST /project/:id/iam/organizations/:entitySlug/members',
      'POST /project/:id/iam/organizations/:entitySlug/members/:profileId',
      'POST /project/:id/iam/organizations/:entitySlug/members/:profileId/remove',
      'POST /project/:id/iam/permissions/default', 'POST /project/:id/iam/users', 'POST /project/:id/iam/users/:profileId',
      'POST /project/:id/iam/users/:profileId/remove',
      'POST /project/:id/inquiry/:inquiryId',
      'POST /project/:id/kits', 'POST /project/:id/llm', 'POST /project/:id/modify',
      'POST /project/:id/production/auth/redirects', 'POST /project/:id/production/domain/attach',
      'POST /project/:id/production/domain/detach', 'POST /project/:id/production/domain/verify',
      'POST /project/:id/production/publish', 'POST /project/:id/production/restart', 'POST /project/:id/production/stop',
      'POST /project/:id/proposals/:messageId/accept', 'POST /project/:id/proposals/:messageId/dismiss',
      'POST /project/:id/records/:kind/:key', 'POST /project/:id/reinit', 'POST /project/:id/rename', 'POST /project/:id/request', 'POST /project/:id/request-with-materials',
      'POST /project/:id/sandbox/apps/:app/restart', 'POST /project/:id/sandbox/rebuild', 'POST /project/:id/sandbox/restart', 'POST /project/:id/sandbox/run',
      'POST /project/:id/sandbox/stop', 'POST /project/:id/steer', 'POST /project/:id/steer-with-materials', 'POST /project/:id/stop',
      'POST /project/:id/structure', 'POST /project/:id/structure/accept',
      'POST /project/attach', 'POST /project/with-choice', 'POST /project/with-materials', 'POST /project/with-references', 'POST /session',
      'POST /session/:sessionId/close', 'POST /session/:sessionId/ops/:opId', 'POST /session/delegated',
      'PUT /:id/file', 'PUT /:id/file',
    ])
    expect(declared.every(protocol => protocol.route.route.protocol !== RouteProtocols.SOCKET)).toBe(true)
    // The alias table, the tree and the typed references name the same routes.
    const leaves = (value: object): string[] => Object.values(value).flatMap(entry =>
      typeof entry === 'string' ? [entry] : 'alias' in entry ? [entry.alias as string] : leaves(entry))
    expect(leaves(connect).sort()).toEqual(declared.map(protocol => protocol.alias).sort())
    const bases = [connect.base, connect.account.base, connect.project.materials.base, connect.project.batches.base]
    expect(leaves(connectRef).sort()).toEqual(declared.map(protocol => protocol.alias).filter(alias => !bases.includes(alias)).sort())
  })

  test('reads and saves a project\'s branding at one path, under the owned base and no paid gate', () => {
    const paid = connectProtocols({
      guard: DEFAULT_GUARD,
      gate: { alias: 'test-gate', params: ['owner'] },
      localLlm: { alias: 'test-paid-llm', params: ['cap'] },
    })
    const get = paid.project.branding.get
    const save = paid.project.branding.save

    expect(get.alias).toBe(connect.project.branding.get)
    expect(save.alias).toBe(connect.project.branding.save)
    expect(get.route.route.path).toBe('/project/:id/branding')
    expect(save.route.route.path).toBe('/project/:id/branding')
    expect(get.route.route.method).toBe(RouteMethod.GET)
    expect(save.route.route.method).toBe(RouteMethod.POST)
    expect(aliasOf(get.route.route.parent)).toBe(connect.base)
    expect(aliasOf(save.route.route.parent)).toBe(connect.base)
    // The paid local-LLM gate sits on the delegated session and the two preference writes alone; the
    // text settings carry no gate of their own and inherit only the base's guard and ownership gate.
    expect(paid.session.openDelegated.gate?.alias).toBe('test-paid-llm')
    expect(protocols(paid).filter(protocol => protocol.gate?.alias === 'test-paid-llm'))
      .toEqual([paid.account.llm.set, paid.session.openDelegated, paid.project.llm.set])
    expect(get.gate).toBeUndefined()
    expect(save.gate).toBeUndefined()
    expect(connectRef.project.branding.save.alias).toBe(connect.project.branding.save)
    expect(connectRef.project.branding.get.alias).toBe(connect.project.branding.get)
  })

  test('the credit switch and the organization defaults copy hang under the project\'s branding path', () => {
    const { credit, copyDefaults } = tree.project.branding

    expect([credit.route.route.path, copyDefaults.route.route.path])
      .toEqual(['/project/:id/branding/credit', '/project/:id/branding/copy-defaults'])
    expect([credit.route.route.method, copyDefaults.route.route.method]).toEqual([RouteMethod.POST, RouteMethod.POST])
    expect([aliasOf(credit.route.route.parent), aliasOf(copyDefaults.route.route.parent)]).toEqual([connect.base, connect.base])
    expect([connectRef.project.branding.credit.alias, connectRef.project.branding.copyDefaults.alias])
      .toEqual([connect.project.branding.credit, connect.project.branding.copyDefaults])
    const body = new Ajv({ strict: false }).compile(ConnectBrandingCreditBodySchema)
    expect(body({ hideCredit: true })).toBe(true)
    expect(body({})).toBe(false)
    expect(body({ hideCredit: 'yes' })).toBe(false)
  })

  test('the configuration routes sit under the owned base, no paid gate; a scope is preview or production', () => {
    const paid = connectProtocols({
      guard: DEFAULT_GUARD,
      gate: { alias: 'test-gate', params: ['owner'] },
      paid: Object.fromEntries(Object.values(ConnectPaidGate).map(kind => [kind, { alias: `gate-${kind}`, params: [kind] }])),
    })
    const { get, save, recollect } = paid.config

    expect([get, save, recollect].map(protocol => `${protocol.route.route.method!.toUpperCase()} ${protocol.route.route.path}`))
      .toEqual(['GET /project/:id/config', 'POST /project/:id/config', 'POST /project/:id/config/recollect'])
    expect([get, save, recollect].map(protocol => aliasOf(protocol.route.route.parent))).toEqual([connect.base, connect.base, connect.base])
    expect([get, save, recollect].map(protocol => protocol.gate)).toEqual([undefined, undefined, undefined])
    expect(connectRef.config.save.alias).toBe(connect.config.save)

    const scope = new Ajv({ strict: false }).compile(ConnectScopeQuerySchema)
    expect(scope({})).toBe(true)
    expect(scope({ scope: 'production' })).toBe(true)
    expect(scope({ scope: 'ephemeral' })).toBe(true)
    expect(scope({ scope: null })).toBe(true)
    expect(scope({ scope: 'local' })).toBe(false)
  })

  test('a configuration save is a closed patch of environment variable names and values', () => {
    const validate = new Ajv({ strict: false }).compile(ConnectConfigSaveBodySchema)

    expect(validate({})).toBe(true)
    expect(validate({ backend: [{ name: 'STRIPE_KEY', value: 'sk_test' }], frontend: [{ name: 'PUBLIC_URL', value: '' }] })).toBe(true)
    expect(validate({ backend: [{ name: '1BAD', value: 'x' }] })).toBe(false)
    expect(validate({ backend: [{ name: 'WITH-DASH', value: 'x' }] })).toBe(false)
    expect(validate({ backend: [{ name: 'KEY' }] })).toBe(false)
    expect(validate({ backend: [{ name: 'KEY', value: 'x', set: true }] })).toBe(false)
    expect(validate({ secrets: [] })).toBe(false)
    const many = Array.from({ length: CONNECT_CONFIG_SAVE_MAX + 1 }, (_, at) => ({ name: `K${at}`, value: '' }))
    expect(validate({ frontend: many })).toBe(false)
  })

  test('the organization defaults are read, patched and backfilled under the account base', () => {
    const { get, save, backfill } = tree.account.branding

    expect([get, save, backfill].map(protocol => `${protocol.route.route.method!.toUpperCase()} ${protocol.route.route.path}`))
      .toEqual(['GET /branding', 'POST /branding', 'POST /branding/backfill'])
    expect([get, save, backfill].map(protocol => aliasOf(protocol.route.route.parent)))
      .toEqual([connect.account.base, connect.account.base, connect.account.base])
    expect(connectRef.account.branding.backfill.alias).toBe(connect.account.branding.backfill)
    const validate = new Ajv({ strict: false }).compile(ConnectOrganizationBrandingSaveSchema)
    expect(validate({ organizationName: 'Acme' })).toBe(true)
    expect(validate({ organizationName: '' })).toBe(false)
    expect(validate({ copyright: '© Acme', termsUrl: '/terms' })).toBe(false)
  })

  test('a create names the caller\'s unattached delegated session, or none', () => {
    const create = new Ajv({ strict: false }).compile(ConnectCreateBodySchema)

    expect(create({ prompt: 'A booking app' })).toBe(true)
    expect(create({ prompt: 'A booking app', target: 'local', sessionId: 'session-1' })).toBe(true)
    expect(create({ prompt: 'A booking app', sessionId: null })).toBe(true)
    expect(create({ prompt: 'A booking app', sessionId: '' })).toBe(false)
    expect(create({ prompt: 'A booking app', llmMode: 'local' })).toBe(false)
  })

  test('the branding save body is a patch of strings that can never carry the credit', () => {
    const validate = new Ajv({ strict: false }).compile(ConnectProjectBrandingSaveSchema)

    expect(validate({})).toBe(true)
    expect(validate({ googleTag: 'GTM-ABCD123', termsUrl: '/terms', privacyUrl: '' })).toBe(true)
    expect(validate({ copyright: '' })).toBe(false)
    expect(validate({ hideCredit: true })).toBe(false)
    expect(validate({ credit: { hidden: true } })).toBe(false)
    expect(validate({ googleTag: 'G-'.padEnd(CONNECT_BRANDING_GOOGLE_TAG_MAX + 1, 'X') })).toBe(false)
  })

  test('keeps story mutations in planning and exposes only the composed story status', () => {
    expect(Object.keys(tree.story)).toEqual(['status'])
    expect(Object.keys(connect.story)).toEqual(['status'])
    expect(Object.keys(connectRef.story)).toEqual(['status'])
    expect(tree.story.status.route.route.path).toBe('/project/:id/story/:storyId/status')
  })
  test('has no generic connector job endpoint', () => {
    expect((tree.project as Record<string, unknown>).job).toBeUndefined()
    expect((connect.project as Record<string, unknown>).job).toBeUndefined()
    expect((connectRef.project as Record<string, unknown>).job).toBeUndefined()
  })

  test('describes and applies planning kits at one project path, under the owned base and no paid gate', () => {
    const paid = connectProtocols({
      guard: DEFAULT_GUARD,
      gate: { alias: 'test-gate', params: ['owner'] },
      localLlm: { alias: 'test-paid-llm', params: ['cap'] },
    })
    const { describe: list, apply } = paid.project.kit

    expect([list.alias, apply.alias]).toEqual([connect.project.kit.describe, connect.project.kit.apply])
    expect([list.route.route.path, apply.route.route.path]).toEqual(['/project/:id/kits', '/project/:id/kits'])
    expect([list.route.route.method, apply.route.route.method]).toEqual([RouteMethod.GET, RouteMethod.POST])
    expect([aliasOf(list.route.route.parent), aliasOf(apply.route.route.parent)]).toEqual([connect.base, connect.base])
    expect([list.gate, apply.gate]).toEqual([undefined, undefined])
    expect([connectRef.project.kit.describe.alias, connectRef.project.kit.apply.alias])
      .toEqual([connect.project.kit.describe, connect.project.kit.apply])
  })

  test('the kit view, the describe reply, the apply body and its result are closed shapes', () => {
    const ajv = new Ajv({ strict: false })
    const view = ajv.compile(PlanningKitViewSchema)
    const reply = ajv.compile(ConnectKitDescribeSchema)
    const body = ajv.compile(ConnectKitApplyBodySchema)
    const result = ajv.compile(ConnectKitApplyResultSchema)
    const kit = {
      id: 'project', kind: 'project', title: 'Project tracking', purpose: 'Tasks moving to done',
      container: { key: 'workspace', label: 'Project' },
      types: [{ key: 'task', label: 'Task', flow: 'task' }],
      flows: [{ key: 'task', label: 'Task', statuses: [{ key: 'open', label: 'Open', intrinsic: 'planned' }] }],
    }

    expect(view(kit)).toBe(true)
    expect(view({ ...kit, extra: true })).toBe(false)
    expect(view({ ...kit, types: [{ key: 'task', label: 'Task' }] })).toBe(false)
    expect(reply({ kits: [kit] })).toBe(true)
    expect(body({ kit: 'project' })).toBe(true)
    expect(body({ kit: 'project', types: ['task', 'bug'] })).toBe(true)
    expect(body({ kit: 'project', types: null })).toBe(true)
    expect(body({ kit: '' })).toBe(false)
    expect(body({ types: ['task'] })).toBe(false)
    expect(body({ kit: 'project', force: true })).toBe(false)
    expect(result({ applied: ['task'], skipped: ['bug'], warnings: [] })).toBe(true)
    expect(result({ applied: ['task'], skipped: [] })).toBe(false)
  })

  test('collects a delegated write by its call id: one GET under the base guard and no paid gate', () => {
    const paid = connectProtocols({
      guard: DEFAULT_GUARD,
      gate: { alias: 'test-gate', params: ['owner'] },
      localLlm: { alias: 'test-paid-llm', params: ['cap'] },
    })
    const collect = paid.call.collect

    expect(collect.alias).toBe(connect.call.collect)
    expect(collect.route.route.path).toBe('/call/:callId')
    expect(collect.route.route.method).toBe(RouteMethod.GET)
    expect(aliasOf(collect.route.route.parent)).toBe(connect.base)
    expect(collect.gate).toBeUndefined()
    expect(connectRef.call.collect.alias).toBe(connect.call.collect)
    // The timing contract the platform and the connector both read.
    expect(CONNECT_CALL_HEADER).toBe('x-viable-call')
    expect([CONNECT_CALL_ACCEPT_MS, CONNECT_CALL_COLLECT_WAIT_SEC, CONNECT_CALL_LOST_MS]).toEqual([20_000, 25, 90_000])
    expect(Object.values(ConnectCallState)).toEqual(['pending', 'settled', 'lost'])
  })

  test('the pending answer, the collect params and query, and the result are closed shapes', () => {
    const ajv = new Ajv({ strict: false })
    const pending = ajv.compile(ConnectCallPendingSchema)
    const params = ajv.compile(ConnectCallCollectParamsSchema)
    const query = ajv.compile(ConnectCallCollectQuerySchema)
    const result = ajv.compile(ConnectCallResultSchema)
    const id = '0b6f6c1e-8d4c-4a57-9f2a-3c1d2e4f5a6b'

    expect(pending({ pending: id })).toBe(true)
    expect(pending({ pending: '' })).toBe(false)
    expect(pending({ pending: id, value: 1 })).toBe(false)
    expect(params({ callId: id })).toBe(true)
    expect(params({})).toBe(false)
    expect(query({})).toBe(true)
    expect(query({ wait: CONNECT_CALL_COLLECT_WAIT_SEC })).toBe(true)
    expect(query({ wait: null })).toBe(true)
    expect(query({ wait: CONNECT_CALL_COLLECT_WAIT_SEC + 1 })).toBe(false)
    expect(result({ state: 'pending' })).toBe(true)
    // Any JSON as the value — an object, an array, a scalar, null.
    for (const value of [{ project: { id: 'p1' } }, ['a'], 'text', 3, null]) {
      expect(result({ state: 'settled', outcome: 'ok', value })).toBe(true)
    }
    expect(result({ state: 'settled', error: 'ViableConnectResilientError|||viable-connect:x|||' })).toBe(true)
    expect(result({ state: 'lost' })).toBe(true)
    expect(result({ state: 'done' })).toBe(false)
    expect(result({ state: 'settled', extra: true })).toBe(false)
  })

  test('the account base is a root of its own, under the account gate, never a child of the project base', () => {
    const gated = connectProtocols({
      guard: DEFAULT_GUARD,
      gate: { alias: 'test-gate', params: ['owner'] },
      accountGate: { alias: 'test-gate', params: ['account'] },
    })

    expect(gated.account.base.alias).toBe(connect.account.base)
    expect(gated.account.base.route.route.path).toBe('/connect/account')
    expect(gated.account.base.route.route.parent).toBeUndefined()
    expect(gated.account.base.route.route.method).toBeUndefined()
    expect(gated.account.base.gate).toEqual({ alias: 'test-gate', params: ['account'] })
    expect(gated.account.base.guards).toEqual([DEFAULT_GUARD])
    expect(gated.base.gate).toEqual({ alias: 'test-gate', params: ['owner'] })
    // Without an account gate the base still carries the guard.
    expect(tree.account.base.gate).toBeUndefined()
    expect(tree.account.base.guards).toEqual([DEFAULT_GUARD])
  })

  test('the paid map injects each gate by kind, and the deprecated local-LLM option still reads', () => {
    const paid = Object.fromEntries(Object.values(ConnectPaidGate)
      .map(kind => [kind, { alias: `gate-${kind}`, params: [`param:${kind}`] }]))
    const mapped = connectProtocols({ guard: DEFAULT_GUARD, paid })

    expect(Object.values(ConnectPaidGate)).toEqual([
      'local-llm', 'whitelabel', 'custom-domain', 'production-standalone', 'published-sites',
    ])
    expect(mapped.session.openDelegated.gate).toEqual({ alias: 'gate-local-llm', params: ['param:local-llm'] })
    // Only the routes that spend something carry a payment gate.
    expect(protocols(mapped).filter(protocol => protocol.gate?.alias.startsWith('gate-')).map(protocol => protocol.alias))
      .toEqual([
        connect.account.llm.set, connect.session.openDelegated, connect.project.llm.set, connect.project.branding.credit,
        connect.production.publish, connect.production.domain.attach, connect.production.auth.get,
        connect.production.auth.redirects,
      ])
    expect([mapped.account.llm.set.gate, mapped.project.llm.set.gate]).toEqual([
      { alias: 'gate-local-llm', params: ['param:local-llm'] }, { alias: 'gate-local-llm', params: ['param:local-llm'] },
    ])
    expect(mapped.project.branding.credit.gate).toEqual({ alias: 'gate-whitelabel', params: ['param:whitelabel'] })
    expect([
      mapped.production.publish.gate, mapped.production.domain.attach.gate, mapped.production.auth.get.gate,
      mapped.production.auth.redirects.gate,
    ]).toEqual([
      { alias: 'gate-published-sites', params: ['param:published-sites'] },
      { alias: 'gate-custom-domain', params: ['param:custom-domain'] },
      { alias: 'gate-production-standalone', params: ['param:production-standalone'] },
      { alias: 'gate-production-standalone', params: ['param:production-standalone'] },
    ])
    // A deployment that names no white-label gate leaves the credit switch under ownership alone.
    expect(connectProtocols({ guard: DEFAULT_GUARD }).project.branding.credit.gate).toBeUndefined()

    const legacy = connectProtocols({ guard: DEFAULT_GUARD, localLlm: { alias: 'legacy', params: ['cap'] } })
    expect(legacy.session.openDelegated.gate).toEqual({ alias: 'legacy', params: ['cap'] })
    // The map wins over the deprecated option.
    const both = connectProtocols({
      guard: DEFAULT_GUARD, localLlm: { alias: 'legacy', params: ['cap'] },
      paid: { [ConnectPaidGate.LocalLlm]: { alias: 'mapped', params: ['cap'] } },
    })
    expect(both.session.openDelegated.gate?.alias).toBe('mapped')
    expect(connectProtocols({ guard: DEFAULT_GUARD }).session.openDelegated.gate).toBeUndefined()
  })

  test('deletes a project under the owned base, no payment gate; no force-unlock is declared', () => {
    const paid = connectProtocols({
      guard: DEFAULT_GUARD,
      gate: { alias: 'test-gate', params: ['owner'] },
      localLlm: { alias: 'test-paid-llm', params: ['cap'] },
    })
    const { destroy } = paid.project

    expect([destroy.route.route.path, destroy.route.route.method]).toEqual(['/project/:id', RouteMethod.DELETE])
    expect(aliasOf(destroy.route.route.parent)).toBe(connect.base)
    expect(destroy.gate).toBeUndefined()
    expect(connectRef.project.destroy.alias).toBe(connect.project.destroy)
    expect('unlock' in paid.project).toBe(false)
  })

  test('stops, steers and batches a project\'s stories under the owned base, no payment gate, closed bodies', () => {
    const paid = connectProtocols({
      guard: DEFAULT_GUARD,
      gate: { alias: 'test-gate', params: ['owner'] },
      paid: Object.fromEntries(Object.values(ConnectPaidGate).map(kind => [kind, { alias: `gate-${kind}`, params: [kind] }])),
    })
    const { stop, steer, batch } = paid.project
    const routes = [stop, steer, batch.start, batch.get, batch.cancel]

    expect(routes.map(route => `${route.route.route.method!.toUpperCase()} ${route.route.route.path}`)).toEqual([
      'POST /project/:id/stop', 'POST /project/:id/steer', 'POST /project/:id/batch', 'GET /project/:id/batch',
      'POST /project/:id/batch/cancel',
    ])
    expect(routes.every(route => aliasOf(route.route.route.parent) === connect.base)).toBe(true)
    // A stop spends nothing, a message joins a paid run, and each batch story passes the story gate inside.
    expect(routes.map(route => route.gate)).toEqual(routes.map(() => undefined))
    // Never addressed as a story route: a batch belongs to the project.
    expect(routes.some(route => route.route.route.path.includes('/story'))).toBe(false)
    expect([
      connectRef.project.stop.alias, connectRef.project.steer.alias, connectRef.project.batch.start.alias,
      connectRef.project.batch.get.alias, connectRef.project.batch.cancel.alias,
    ]).toEqual([
      connect.project.stop, connect.project.steer, connect.project.batch.start, connect.project.batch.get,
      connect.project.batch.cancel,
    ])

    const ajv = new Ajv({ strict: false })
    const stopBody = ajv.compile(AgentStopArgsSchema)
    expect(stopBody({})).toBe(true)
    expect(stopBody({ scope: AgentStopScope.Workcard, storyId: 'card-1', confirm: true })).toBe(true)
    // A connector serialises an unset optional as `null`: the nullable enum carries it.
    expect(stopBody({ scope: null, storyId: null, confirm: null })).toBe(true)
    expect(stopBody({ scope: 'everything' })).toBe(false)
    expect(stopBody({ scope: AgentStopScope.Run, force: true })).toBe(false)
    const steerBody = ajv.compile(AgentSteerArgsSchema)
    expect(steerBody({ prompt: 'use the blue accent' })).toBe(true)
    expect(steerBody({ prompt: '' })).toBe(false)
    expect(steerBody({ prompt: 'x'.repeat(AGENT_STEER_PROMPT_MAX + 1) })).toBe(false)
    expect(steerBody({ prompt: 'x', id: 'm1' })).toBe(false)
    const startBody = ajv.compile(WorkcardBatchStartArgsSchema)
    expect(startBody({})).toBe(true)
    expect(startBody({ stories: null })).toBe(true)
    expect(startBody({ stories: ['c1', 'c2'] })).toBe(true)
    // An empty selection reaches the platform, which answers it as the phrased WorkcardBatchEmpty.
    expect(startBody({ stories: [] })).toBe(true)
    expect(startBody({ stories: ['c1', 'c1'] })).toBe(false)
    expect(startBody({ stories: Array.from({ length: WORKCARD_BATCH_MAX + 1 }, (_, at) => `c${at}`) })).toBe(false)
    expect(startBody({ stories: ['c1'], kind: 'conversion' })).toBe(false)
  })

  test('a proceed carries the person\'s edits as an optional closed patch', () => {
    const validate = new Ajv({ strict: false }).compile(ConnectConvertProceedBodySchema)

    expect(validate({ decision: 'extract' })).toBe(true)
    expect(validate({ decision: 'extract', update: { name: 'Shop', specification: '# Spec' } })).toBe(true)
    expect(validate({ decision: 'extract', update: {} })).toBe(true)
    expect(validate({ decision: 'extract', update: null })).toBe(true)
    expect(validate({ decision: 'extract', update: { name: '' } })).toBe(false)
    // The alias is not part of the patch: the preview host and the slot were composed from it.
    expect(validate({ decision: 'extract', update: { alias: 'other' } })).toBe(false)
    expect(validate({ decision: 'extract', update: { title: 'Shop' } })).toBe(false)
  })

  test('reads, writes and deletes one file at one path, lists metadata, and controls the preview — owned base, no paid gate', () => {
    const paid = connectProtocols({
      guard: DEFAULT_GUARD,
      gate: { alias: 'test-gate', params: ['owner'] },
      paid: Object.fromEntries(Object.values(ConnectPaidGate).map(kind => [kind, { alias: `gate-${kind}`, params: [kind] }])),
    })
    const { get, save, remove, meta } = paid.files
    const { run, restart, stop, rebuild } = paid.sandbox
    const leaves = [get, save, remove, meta, run, restart, stop, rebuild, paid.slot.list]

    expect([get, save, remove].map(protocol => protocol.route.route.path))
      .toEqual(['/project/:id/files/content', '/project/:id/files/content', '/project/:id/files/content'])
    expect([get, save, remove, meta].map(protocol => protocol.route.route.method))
      .toEqual([RouteMethod.GET, RouteMethod.POST, RouteMethod.DELETE, RouteMethod.GET])
    expect(meta.route.route.path).toBe('/project/:id/files/meta')
    expect([run, restart, stop, rebuild].map(protocol => protocol.route.route.path)).toEqual([
      '/project/:id/sandbox/run', '/project/:id/sandbox/restart', '/project/:id/sandbox/stop', '/project/:id/sandbox/rebuild',
    ])
    expect(paid.slot.list.route.route.path).toBe('/slot')
    expect(paid.slot.list.route.route.method).toBe(RouteMethod.GET)
    expect(leaves.map(protocol => aliasOf(protocol.route.route.parent))).toEqual(leaves.map(() => connect.base))
    expect(leaves.map(protocol => protocol.gate)).toEqual(leaves.map(() => undefined))
    expect([connectRef.files.save.alias, connectRef.sandbox.rebuild.alias, connectRef.slot.list.alias])
      .toEqual([connect.files.save, connect.sandbox.rebuild, connect.slot.list])
  })

  test('a write and a delete start a file operation, read back by id — owned base, no paid gate, closed shapes', () => {
    const paid = connectProtocols({
      guard: DEFAULT_GUARD,
      gate: { alias: 'test-gate', params: ['owner'] },
      paid: Object.fromEntries(Object.values(ConnectPaidGate).map(kind => [kind, { alias: `gate-${kind}`, params: [kind] }])),
    })
    const { write, removal, operation } = paid.files
    const leaves = [write, removal, operation]

    expect(leaves.map(protocol => protocol.alias)).toEqual([connect.files.write, connect.files.removal, connect.files.operation])
    expect(leaves.map(protocol => `${protocol.route.route.method!.toUpperCase()} ${protocol.route.route.path}`)).toEqual([
      'POST /project/:id/files/write', 'POST /project/:id/files/removal', 'GET /project/:id/files/operation/:operation',
    ])
    expect(leaves.map(protocol => aliasOf(protocol.route.route.parent))).toEqual(leaves.map(() => connect.base))
    expect(leaves.map(protocol => protocol.gate)).toEqual(leaves.map(() => undefined))
    expect([connectRef.files.write.alias, connectRef.files.removal.alias, connectRef.files.operation.alias])
      .toEqual([connect.files.write, connect.files.removal, connect.files.operation])
    // The released bodies: the start of a write takes `save`'s, the start of a delete `remove`'s path.
    expect(write.contract?.requestSchemas?.body).toEqual(ConnectFileSaveBodySchema as never)
    expect(removal.contract?.requestSchemas?.body).toEqual(ConnectFileQuerySchema as never)

    const ajv = new Ajv({ coerceTypes: true })
    const params = ajv.compile(ConnectFileOperationParamsSchema)
    expect(params({ id: 'p1', operation: 'Ab3' })).toBe(true)
    expect(params({ id: 'p1', operation: 'a/b' })).toBe(false)
    expect(params({ id: 'p1', operation: 'x'.repeat(CONNECT_FILE_OPERATION_MAX + 1) })).toBe(false)
    const query = ajv.compile(ConnectFileOperationQuerySchema)
    expect(query({})).toBe(true)
    expect(query({ wait: '15' })).toBe(true)
    expect(query({ wait: CONNECT_FILE_OPERATION_WAIT_SEC + 1 })).toBe(false)
    expect(query({ wait: -1 })).toBe(false)
    expect(query({ wait: 1, other: 1 })).toBe(false)
    const answer = new Ajv().compile(ConnectFileOperationSchema)
    expect(answer({ operation: 'Ab3', kind: FileOperationKind.Write, path: 'a.ts', state: FileWriteState.Queued, updatedAt: '2026-12-22T00:00:00.000Z' })).toBe(true)
    expect(answer({ operation: 'Ab3', state: FileWriteState.Expired })).toBe(true)
    expect(answer({
      operation: 'Ab3', kind: FileOperationKind.Delete, path: 'a.ts', state: FileWriteState.Saved, written: true,
      build: FileWriteBuild.Failed, buildWarning: 'TS2304', updatedAt: '2026-12-22T00:00:00.000Z',
    })).toBe(true)
    expect(answer({ operation: 'Ab3', state: 'done' })).toBe(false)
    expect(answer({ operation: 'Ab3', state: FileWriteState.Lost, projectId: 'p1' })).toBe(false)
    expect(Object.values(FileWriteState)).toEqual(['queued', 'writing', 'building', 'saved', 'failed', 'lost', 'expired'])
  })

  test('reads a project\'s applications and restarts one of the preview\'s — owned base, no paid gate', () => {
    const paid = connectProtocols({
      guard: DEFAULT_GUARD,
      gate: { alias: 'test-gate', params: ['owner'] },
      paid: Object.fromEntries(Object.values(ConnectPaidGate).map(kind => [kind, { alias: `gate-${kind}`, params: [kind] }])),
    })
    const { apps } = paid.project
    const { restartApp } = paid.sandbox

    expect([apps, restartApp].map(protocol => `${protocol.route.route.method!.toUpperCase()} ${protocol.route.route.path}`))
      .toEqual(['GET /project/:id/apps', 'POST /project/:id/sandbox/apps/:app/restart'])
    expect([apps, restartApp].map(protocol => aliasOf(protocol.route.route.parent))).toEqual([connect.base, connect.base])
    expect([apps.gate, restartApp.gate]).toEqual([undefined, undefined])
    expect([apps.alias, restartApp.alias]).toEqual([connect.project.apps, connect.sandbox.restartApp])
    expect([connectRef.project.apps.alias, connectRef.sandbox.restartApp.alias])
      .toEqual([connect.project.apps, connect.sandbox.restartApp])

    const ajv = new Ajv({ strict: false })
    const params = ajv.compile(ConnectAppParamsSchema)
    const body = ajv.compile(ConnectAppRestartBodySchema)
    expect(params({ id: 'p1', app: 'main' })).toBe(true)
    expect(params({ id: 'p1', app: 'backoffice' })).toBe(true)
    // An app's name never carries a hyphen, an upper-case letter or a path.
    for (const app of ['admin-web', 'Admin', 'a', '../x', '']) expect([app, params({ id: 'p1', app })]).toEqual([app, false])
    expect(params({ id: 'p1' })).toBe(false)
    // The body is closed: the sides of the app, nothing else.
    expect(body({})).toBe(true)
    expect(body({ api: true, web: false })).toBe(true)
    expect(body({ web: true })).toBe(true)
    expect(body({ api: true, worker: true })).toBe(false)
    expect(body({ api: 'yes' })).toBe(false)
  })

  test('changes a project\'s apps — three POSTs under the owned base, no paid gate, closed bodies', () => {
    const paid = connectProtocols({
      guard: DEFAULT_GUARD,
      gate: { alias: 'test-gate', params: ['owner'] },
      paid: Object.fromEntries(Object.values(ConnectPaidGate).map(kind => [kind, { alias: `gate-${kind}`, params: [kind] }])),
    })
    const { add, addArea, bindArea } = paid.apps
    const leaves = [add, addArea, bindArea]

    expect(leaves.map(protocol => `${protocol.route.route.method!.toUpperCase()} ${protocol.route.route.path}`))
      .toEqual(['POST /project/:id/apps/add', 'POST /project/:id/apps/areas/add', 'POST /project/:id/apps/areas/bind'])
    expect(leaves.map(protocol => aliasOf(protocol.route.route.parent))).toEqual(leaves.map(() => connect.base))
    expect(leaves.map(protocol => protocol.gate)).toEqual(leaves.map(() => undefined))
    expect(leaves.map(protocol => protocol.alias)).toEqual([connect.apps.add, connect.apps.addArea, connect.apps.bindArea])
    expect([connectRef.apps.add.alias, connectRef.apps.addArea.alias, connectRef.apps.bindArea.alias])
      .toEqual([connect.apps.add, connect.apps.addArea, connect.apps.bindArea])

    const ajv = new Ajv({ strict: false })
    const app = ajv.compile(ConnectAppAddBodySchema)
    const area = ajv.compile(ConnectAreaAddBodySchema)
    const bind = ajv.compile(ConnectAreaBindBodySchema)
    expect(app({ name: 'partners' })).toBe(true)
    expect(app({ name: 'partners', mount: 'partners', areas: ['admin'] })).toBe(true)
    expect(app({ name: 'partners', newArea: { key: 'partner-portal', kind: 'user', label: 'Partner portal' } })).toBe(true)
    // An app's name and mount are a slug; the new area's kind is one of the four.
    for (const name of ['Partners', 'p', 'partner-portal', '']) expect([name, app({ name })]).toEqual([name, false])
    expect(app({ name: 'partners', mount: '/partners' })).toBe(false)
    expect(app({ name: 'partners', newArea: { key: 'partners', kind: 'partner' } })).toBe(false)
    expect(app({ name: 'partners', areas: ['Admin Area'] })).toBe(false)
    expect(app({ name: 'partners', extra: true })).toBe(false)
    expect(area({ key: 'field-ops', kind: 'user' })).toBe(true)
    expect(area({ key: 'field-ops', kind: 'operator', app: 'backoffice', segment: 'field', label: 'Field', restricted: true })).toBe(true)
    expect(area({ key: 'field-ops' })).toBe(false)
    expect(area({ key: 'Field Ops', kind: 'user' })).toBe(false)
    expect(area({ key: 'field-ops', kind: 'user', segment: '/field' })).toBe(false)
    expect(bind({ area: 'field-ops', app: 'admin' })).toBe(true)
    expect(bind({ area: 'field-ops' })).toBe(false)
    expect(bind({ area: 'field-ops', app: 'admin', force: true })).toBe(false)
  })

  test('the file query, the write body and the metadata query are closed shapes', () => {
    const ajv = new Ajv({ strict: false })
    const query = ajv.compile(ConnectFileQuerySchema)
    const body = ajv.compile(ConnectFileSaveBodySchema)
    const meta = ajv.compile(ConnectFileMetaQuerySchema)

    expect(query({ path: 'sources/web/src/app.tsx' })).toBe(true)
    expect(query({ path: '' })).toBe(false)
    expect(query({ path: 'x'.repeat(CONNECT_FILE_PATH_MAX + 1) })).toBe(false)
    expect(query({})).toBe(false)
    expect(body({ path: 'README.md', content: '' })).toBe(true)
    expect(body({ path: 'README.md' })).toBe(false)
    expect(body({ path: 'README.md', content: 'x', mode: 'append' })).toBe(false)
    expect(meta({ kind: 'stories' })).toBe(true)
    expect(meta({ kind: 'meta', category: 'ux' })).toBe(true)
    expect(meta({ kind: 'meta', category: null })).toBe(true)
    expect(meta({ kind: 'sources' })).toBe(false)
    expect(meta({ kind: 'all', category: 'design' })).toBe(false)
  })
  test('the inference preference: the person\'s under the account base, the project\'s under the owned base — read free, set paid', () => {
    const paid = connectProtocols({
      guard: DEFAULT_GUARD,
      gate: { alias: 'test-gate', params: ['owner'] },
      accountGate: { alias: 'test-gate', params: ['account'] },
      localLlm: { alias: 'test-paid-llm', params: ['cap'] },
    })
    const { account, project } = paid

    expect([account.llm.get, account.llm.set, project.llm.get, project.llm.set]
      .map(protocol => `${protocol.route.route.method!.toUpperCase()} ${protocol.route.route.path}`))
      .toEqual(['GET /llm', 'POST /llm', 'GET /project/:id/llm', 'POST /project/:id/llm'])
    expect([account.llm.get, account.llm.set].map(protocol => aliasOf(protocol.route.route.parent)))
      .toEqual([connect.account.base, connect.account.base])
    expect([project.llm.get, project.llm.set].map(protocol => aliasOf(protocol.route.route.parent)))
      .toEqual([connect.base, connect.base])
    expect([account.llm.get.gate, project.llm.get.gate]).toEqual([undefined, undefined])
    expect([account.llm.set.gate?.alias, project.llm.set.gate?.alias]).toEqual(['test-paid-llm', 'test-paid-llm'])
    expect([connectRef.account.llm.set.alias, connectRef.project.llm.set.alias])
      .toEqual([connect.account.llm.set, connect.project.llm.set])

    const ajv = new Ajv({ strict: false })
    const accountBody = ajv.compile(ConnectLlmBodySchema)
    const projectBody = ajv.compile(ConnectProjectLlmBodySchema)
    expect(accountBody({ llmMode: 'local' })).toBe(true)
    expect(accountBody({ llmMode: null })).toBe(false)
    expect(projectBody({ llmMode: 'cloud' })).toBe(true)
    // `null` inherits the person's preference — it is a value, not an omission.
    expect(projectBody({ llmMode: null })).toBe(true)
    expect(projectBody({})).toBe(false)
    expect(projectBody({ llmMode: 'inherit' })).toBe(false)
  })

  test('access tokens are listed and revoked under the account base, never minted, and never under the browser\'s /tokens mount', () => {
    const { list, revoke } = tree.account.tokens

    expect(Object.keys(tree.account.tokens)).toEqual(['list', 'revoke'])
    expect(Object.keys(connect.account.tokens)).toEqual(['list', 'revoke'])
    expect([list, revoke].map(protocol => `${protocol.route.route.method!.toUpperCase()} ${protocol.route.route.path}`))
      .toEqual(['GET /access-tokens', 'POST /access-tokens/:id/revoke'])
    expect([list, revoke].map(protocol => aliasOf(protocol.route.route.parent))).toEqual([connect.account.base, connect.account.base])
    const params = new Ajv({ strict: false }).compile(ConnectAccessTokenParamsSchema)
    expect(params({ id: 'token-1' })).toBe(true)
    expect(params({ id: '' })).toBe(false)
    expect(params({ id: 't'.repeat(CONNECT_TOKEN_ID_MAX + 1) })).toBe(false)
    expect(params({ id: 'token-1', name: 'x' })).toBe(false)
  })

  test('marketing consents are read and withdrawn under the account base — a body that cannot grant', () => {
    const { status, withdraw } = tree.account.privacy

    expect(Object.keys(tree.account.privacy)).toEqual(['status', 'withdraw'])
    expect([status, withdraw].map(protocol => `${protocol.route.route.method!.toUpperCase()} ${protocol.route.route.path}`))
      .toEqual(['GET /privacy', 'POST /privacy/withdraw'])
    expect([status, withdraw].map(protocol => aliasOf(protocol.route.route.parent))).toEqual([connect.account.base, connect.account.base])
    const body = new Ajv({ strict: false }).compile(ConnectPrivacyWithdrawBodySchema)
    expect(body({ keys: ['marketing.email'] })).toBe(true)
    expect(body({ keys: [] })).toBe(false)
    expect(body({ keys: ['marketing.email', 'marketing.email'] })).toBe(false)
    expect(body({ keys: Array.from({ length: CONNECT_PRIVACY_KEYS_MAX + 1 }, (_, at) => `k${at}`) })).toBe(false)
    expect(body({ keys: ['marketing.email'], granted: true })).toBe(false)
    expect(body({ decisions: [{ key: 'marketing.email', granted: true }] })).toBe(false)
  })

  test('a stashed prompt is collected under the account base with the guest pickup\'s reference shape', () => {
    const { pickup } = tree.account.intent

    expect(`${pickup.route.route.method!.toUpperCase()} ${pickup.route.route.path}`).toBe('POST /intent/pickup')
    expect(aliasOf(pickup.route.route.parent)).toBe(connect.account.base)
    const body = new Ajv({ strict: false }).compile(ConnectIntentPickupBodySchema)
    expect(body({ ref: 'A'.repeat(24) })).toBe(true)
    expect(body({ ref: '0'.repeat(24) })).toBe(false)
    expect(body({ ref: 'A'.repeat(23) })).toBe(false)
    expect(body({ ref: 'A'.repeat(24), prompt: 'x' })).toBe(false)
  })

  test('git and GitHub sit under the owned base, no paid gate, and nothing completes a GitHub authorization', () => {
    const paid = connectProtocols({
      guard: DEFAULT_GUARD,
      gate: { alias: 'test-gate', params: ['owner'] },
      paid: Object.fromEntries(Object.values(ConnectPaidGate).map(kind => [kind, { alias: `gate-${kind}`, params: [kind] }])),
    })
    const routes = [...Object.values(paid.git), ...Object.values(paid.github)]

    expect(routes.map(protocol => aliasOf(protocol.route.route.parent))).toEqual(routes.map(() => connect.base))
    expect(routes.map(protocol => protocol.gate)).toEqual(routes.map(() => undefined))
    expect(Object.keys(connect.git)).toEqual(['status', 'log', 'commit', 'discard', 'revert'])
    expect(Object.keys(connect.github))
      .toEqual(['authorize', 'publish', 'push', 'pull', 'disconnect', 'repos', 'branches', 'link'])
    // Authorized here, completed only by the web application GitHub returns to.
    const everyAlias = [...Object.values(connect.git), ...Object.values(connect.github)]
    expect(everyAlias.filter(alias => /complete|callback|token/.test(alias))).toEqual([])
    expect(routes.filter(protocol => /complete|callback/.test(protocol.route.route.path)).map(protocol => protocol.alias)).toEqual([])
    expect([connectRef.git.status.alias, connectRef.github.authorize.alias, connectRef.github.link.alias])
      .toEqual([connect.git.status, connect.github.authorize, connect.github.link])

    const ajv = new Ajv({ strict: false })
    const commit = ajv.compile(ConnectGitCommitBodySchema)
    expect(commit({ message: 'feat: x' })).toBe(true)
    expect(commit({ message: '' })).toBe(false)
    expect(commit({ message: 'x'.repeat(201) })).toBe(false)
    const revert = ajv.compile(ConnectGitRevertBodySchema)
    expect(revert({ hash: 'abc1234' })).toBe(true)
    expect(revert({ hash: 'abc12' })).toBe(false)
    expect(revert({ hash: '--hard' })).toBe(false)
    const publish = ajv.compile(ConnectGithubPublishBodySchema)
    expect(publish({})).toBe(true)
    expect(publish({ repoName: 'shop', private: false })).toBe(true)
    expect(publish({ existing: { owner: 'acme', repo: 'shop' } })).toBe(true)
    expect(publish({ existing: { owner: 'acme' } })).toBe(false)
    // No field a credential could travel in.
    expect(publish({ token: 'ghp_x' })).toBe(false)
    const repos = ajv.compile(ConnectGithubRepoQuerySchema)
    expect(repos({ page: 2, search: 'shop' })).toBe(true)
    expect(repos({ page: 0 })).toBe(false)
    const branches = ajv.compile(ConnectGithubBranchQuerySchema)
    expect(branches({ owner: 'acme', repo: 'shop' })).toBe(true)
    expect(branches({ owner: 'acme' })).toBe(false)
    const link = ajv.compile(ConnectGithubLinkBodySchema)
    expect(link({ owner: 'acme', repo: 'shop', branch: 'main' })).toBe(true)
    expect(link({ owner: 'acme', repo: 'shop', branch: '' })).toBe(false)
  })
  test('the production workload sits under the owned base, each route with exactly its browser twin\'s payment kind', () => {
    const paid = connectProtocols({
      guard: DEFAULT_GUARD,
      gate: { alias: 'test-gate', params: ['owner'] },
      paid: Object.fromEntries(Object.values(ConnectPaidGate).map(kind => [kind, { alias: `gate-${kind}`, params: [kind] }])),
    })
    const { production } = paid
    const routes = [
      production.status, production.publish, production.restart, production.stop,
      production.domain.attach, production.domain.verify, production.domain.detach,
      production.auth.get, production.auth.redirects,
    ]

    expect(routes.map(protocol => aliasOf(protocol.route.route.parent))).toEqual(routes.map(() => connect.base))
    expect(routes.map(protocol => protocol.gate?.alias)).toEqual([
      undefined, 'gate-published-sites', undefined, undefined,
      'gate-custom-domain', undefined, undefined,
      'gate-production-standalone', 'gate-production-standalone',
    ])
    expect(routes.map(protocol => `${protocol.route.route.method!.toUpperCase()} ${protocol.route.route.path}`)).toEqual([
      'GET /project/:id/production', 'POST /project/:id/production/publish', 'POST /project/:id/production/restart',
      'POST /project/:id/production/stop', 'POST /project/:id/production/domain/attach',
      'POST /project/:id/production/domain/verify', 'POST /project/:id/production/domain/detach',
      'GET /project/:id/production/auth', 'POST /project/:id/production/auth/redirects',
    ])
    // No route reveals the sign-in's secret, and there is no run verb: a stopped site comes back by restart.
    const everyAlias = routes.map(protocol => protocol.alias)
    expect(everyAlias.filter(alias => /secret|reveal|:run$/.test(alias))).toEqual([])
    expect([connectRef.production.publish.alias, connectRef.production.domain.attach.alias, connectRef.production.auth.get.alias])
      .toEqual([connect.production.publish, connect.production.domain.attach, connect.production.auth.get])

    const ajv = new Ajv({ strict: false })
    const domain = ajv.compile(ConnectProductionDomainBodySchema)
    expect(domain({ domain: 'shop.example.com' })).toBe(true)
    expect(domain({ domain: 'localhost' })).toBe(false)
    expect(domain({ domain: 'https://shop.example.com' })).toBe(false)
    expect(domain({ domain: 'shop.example.com', provider: 'x' })).toBe(false)
    const redirects = ajv.compile(ConnectProductionRedirectsBodySchema)
    expect(redirects({ redirects: [] })).toBe(true)
    expect(redirects({ redirects: ['https://self.example.com/dispatcher'] })).toBe(true)
    expect(redirects({ redirects: Array.from({ length: CONNECT_REDIRECTS_MAX + 1 }, (_, i) => `https://h${i}.test`) })).toBe(false)
    expect(redirects({ redirects: ['x'.repeat(2049)] })).toBe(false)
    expect(redirects({})).toBe(false)
  })

  test('the three feeds are GET reads by cursor — the project\'s under the owned base, the notices under the account base, no paid gate', () => {
    const paid = connectProtocols({
      guard: DEFAULT_GUARD,
      gate: { alias: 'test-gate', params: ['owner'] },
      accountGate: { alias: 'test-gate', params: ['account'] },
      paid: Object.fromEntries(Object.values(ConnectPaidGate).map(kind => [kind, { alias: `gate-${kind}`, params: [kind] }])),
    })
    const routes = [paid.project.activity, paid.account.notifications, paid.files.changes]

    expect(routes.map(protocol => protocol.alias))
      .toEqual([connect.project.activity, connect.account.notifications, connect.files.changes])
    expect(routes.map(protocol => `${protocol.route.route.method!.toUpperCase()} ${protocol.route.route.path}`))
      .toEqual(['GET /project/:id/activity', 'GET /notifications', 'GET /project/:id/files/changes'])
    expect(routes.map(protocol => aliasOf(protocol.route.route.parent)))
      .toEqual([connect.base, connect.account.base, connect.base])
    expect(routes.map(protocol => protocol.gate)).toEqual([undefined, undefined, undefined])
    // Cursor polling, never a socket — the connector holds no connection open.
    expect(routes.every(protocol => protocol.route.route.protocol !== RouteProtocols.SOCKET)).toBe(true)
    expect([connectRef.project.activity.alias, connectRef.account.notifications.alias, connectRef.files.changes.alias])
      .toEqual([connect.project.activity, connect.account.notifications, connect.files.changes])
    expect([CONNECT_FEED_WAIT_MAX_SEC, CONNECT_FEED_LIMIT_MAX, CONNECT_FEED_START]).toEqual([20, 200, '0-0'])
    expect(Object.values(ConnectFeedDetail)).toEqual(['progress', 'thinking'])
    expect(Object.values(ConnectFeedKind)).toContain('thinking')
  })

  test('a feed query is a cursor, a bounded limit and a wait of at most twenty seconds', () => {
    const ajv = new Ajv({ strict: false })
    const query = ajv.compile(ConnectFeedQuerySchema)
    const activity = ajv.compile(ConnectActivityQuerySchema)

    expect(query({})).toBe(true)
    expect(query({ after: '1759800000000-0', limit: 10, wait: CONNECT_FEED_WAIT_MAX_SEC })).toBe(true)
    expect(query({ after: CONNECT_FEED_START })).toBe(true)
    expect(query({ after: null, limit: null, wait: null })).toBe(true)
    expect(query({ wait: CONNECT_FEED_WAIT_MAX_SEC + 1 })).toBe(false)
    expect(query({ limit: 0 })).toBe(false)
    expect(query({ limit: CONNECT_FEED_LIMIT_MAX + 1 })).toBe(false)
    expect(query({ after: '$' })).toBe(false)
    expect(query({ after: '+' })).toBe(false)
    expect(query({ after: '1-0', detail: 'thinking' })).toBe(false)
    expect(activity({ detail: 'thinking' })).toBe(true)
    expect(activity({ detail: null })).toBe(true)
    expect(activity({ detail: 'everything' })).toBe(false)
    expect(activity({ after: '1-0', wait: 5, detail: 'progress' })).toBe(true)
  })

  test('the cards wire: its own routes under the owned base, no paid gate, and closed bodies', () => {
    const owned = connectProtocols({
      guard: DEFAULT_GUARD,
      gate: { alias: 'test-gate', params: ['owner'] },
      localLlm: { alias: 'test-paid-llm', params: ['cap'] },
    })
    const routes = [
      owned.project.request, owned.cards.status, owned.cards.together, owned.cards.plan, owned.cards.runAll, owned.cards.rerun,
      owned.cards.repair, owned.cards.developOnly,
    ]
    expect(routes.map(protocol => `${protocol.route.route.method!.toUpperCase()} ${protocol.route.route.path}`)).toEqual([
      'POST /project/:id/request', 'GET /project/:id/cards/:cardId/status', 'POST /project/:id/cards/together',
      'GET /project/:id/cards/plan', 'POST /project/:id/cards/run-all', 'POST /project/:id/cards/rerun',
      'POST /project/:id/cards/repair', 'POST /project/:id/cards/develop-only',
    ])
    // The legacy modify is untouched: same path, same body schema, answering the project status.
    expect(owned.project.modify.route.route.path).toBe('/project/:id/modify')
    expect(routes.every(protocol => protocol.route.route.parent === connect.base)).toBe(true)
    expect([connectRef.project.request.alias, connectRef.cards.status.alias, connectRef.cards.together.alias, connectRef.cards.plan.alias, connectRef.cards.runAll.alias, connectRef.cards.rerun.alias, connectRef.cards.repair.alias, connectRef.cards.developOnly.alias])
      .toEqual([connect.project.request, connect.cards.status, connect.cards.together, connect.cards.plan, connect.cards.runAll, connect.cards.rerun, connect.cards.repair, connect.cards.developOnly])

    const ajv = new Ajv({ strict: false })
    const together = ajv.compile(ConnectCardsTogetherBodySchema)
    expect(together({ cards: ['a', 'b'], start: true })).toBe(true)
    expect(together({ cards: [] })).toBe(false)
    expect(together({ cards: Array.from({ length: CONNECT_CARDS_TOGETHER_MAX + 1 }, (_, at) => `c${at}`) })).toBe(false)
    expect(together({ cards: ['a'], value: 'x' })).toBe(false)
    const runAll = ajv.compile(ConnectCardsRunAllBodySchema)
    expect(runAll({ assignment: { placements: [{ card: 'a', container: null, order: 0 }], newSpec: { title: 'T', summary: 'S' } } })).toBe(true)
    expect(runAll({ assignment: { placements: [{ card: 'a', order: -1 }] } })).toBe(false)
    expect(runAll({ assignment: { placements: [] }, extra: 1 })).toBe(false)
    const rerun = ajv.compile(ConnectCardsRerunBodySchema)
    expect(rerun({ card: 'c', scope: WorkRerunScope.Failed })).toBe(true)
    expect(rerun({ card: 'c', scope: WorkRerunScope.Unfinished })).toBe(true)
    expect(rerun({ card: 'c', scope: 'all' })).toBe(false)
    expect(rerun({ card: 'c' })).toBe(false)
    expect(rerun({ card: 'c', scope: WorkRerunScope.Failed, members: ['m'] })).toBe(false)
    // Repair project: the card alone — the web's own body, closed.
    const repair = ajv.compile(ConnectCardsRepairBodySchema)
    expect(repair({ card: 'c' })).toBe(true)
    expect(repair({})).toBe(false)
    expect(repair({ card: '' })).toBe(false)
    expect(repair({ card: 'c', scope: WorkRerunScope.Failed })).toBe(false)
    // Develop only: the card alone, closed — the browser tests are what the route itself leaves out.
    const developOnly = ajv.compile(ConnectCardsDevelopOnlyBodySchema)
    expect(developOnly({ card: 'c' })).toBe(true)
    expect(developOnly({ card: '' })).toBe(false)
    expect(developOnly({ card: 'c', e2e: true })).toBe(false)
    const params = ajv.compile(ConnectCardParamsSchema)
    expect(params({ id: 'p', cardId: 'c' })).toBe(true)
    expect(params({ id: 'p' })).toBe(false)
  })

  test('the records wire: read, written whole against what was read, removed — by kind and key, no paid gate', () => {
    const owned = connectProtocols({
      guard: DEFAULT_GUARD,
      gate: { alias: 'test-gate', params: ['owner'] },
      localLlm: { alias: 'test-paid-llm', params: ['cap'] },
    })
    const routes = [owned.records.list, owned.records.get, owned.records.save, owned.records.remove, owned.cards.flow]
    expect(routes.every(protocol => protocol.route.route.parent === connect.base)).toBe(true)
    expect([connectRef.records.list, connectRef.records.get, connectRef.records.save, connectRef.records.remove, connectRef.cards.flow].map(ref => ref.alias))
      .toEqual(routes.map(protocol => protocol.alias))

    const ajv = new Ajv({ strict: false })
    const query = ajv.compile(ConnectRecordsQuerySchema)
    expect([query({}), query({ kind: RecordKind.Test }), query({ kind: 'story' })]).toEqual([true, true, false])
    const params = ajv.compile(ConnectRecordParamsSchema)
    expect(params({ id: 'p', kind: RecordKind.Entity, key: 'order-item' })).toBe(true)
    expect(params({ id: 'p', kind: RecordKind.Entity, key: 'Order Item' })).toBe(false)
    const save = ajv.compile(ConnectRecordSaveBodySchema)
    expect(save({ record: { name: 'Order' }, expect: null })).toBe(true)
    expect(save({ record: { name: 'Order' }, expect: 4 })).toBe(true)
    // What was read has to be named: a write that forgot it would run over somebody else's.
    expect(save({ record: { name: 'Order' } })).toBe(false)
    expect(save({ record: 'Order', expect: null })).toBe(false)
  })

  test('the proposals of a request read beside a card run: their own routes under the owned base, no paid gate, a closed accept', () => {
    const owned = connectProtocols({
      guard: DEFAULT_GUARD,
      gate: { alias: 'test-gate', params: ['owner'] },
      localLlm: { alias: 'test-paid-llm', params: ['cap'] },
    })
    const routes = [owned.project.proposals.list, owned.project.proposals.accept, owned.project.proposals.dismiss]
    expect(routes.map(protocol => `${protocol.route.route.method!.toUpperCase()} ${protocol.route.route.path}`)).toEqual([
      'GET /project/:id/proposals', 'POST /project/:id/proposals/:messageId/accept', 'POST /project/:id/proposals/:messageId/dismiss',
    ])
    expect(routes.every(protocol => protocol.route.route.parent === connect.base)).toBe(true)
    expect([connectRef.project.proposals.list.alias, connectRef.project.proposals.accept.alias, connectRef.project.proposals.dismiss.alias])
      .toEqual([connect.project.proposals.list, connect.project.proposals.accept, connect.project.proposals.dismiss])
    // The released request is untouched: same path, same closed body, the same answer.
    expect(owned.project.request.route.route.path).toBe('/project/:id/request')

    const ajv = new Ajv({ strict: false })
    const params = ajv.compile(ConnectProposalParamsSchema)
    expect(params({ id: 'p', messageId: 'm' })).toBe(true)
    expect(params({ id: 'p' })).toBe(false)
    const accept = ajv.compile(ConnectProposalsAcceptBodySchema)
    expect(accept({})).toBe(true)
    expect(accept({ items: [0, 2] })).toBe(true)
    expect(accept({ items: [] })).toBe(false)
    expect(accept({ items: [CONNECT_PROPOSAL_ITEMS_MAX] })).toBe(false)
    expect(accept({ items: [-1] })).toBe(false)
    expect(accept({ items: [0], confirm: true })).toBe(false)
  })
})

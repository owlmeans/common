import { describe, expect, test } from 'bun:test'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { z } from 'zod'
import { ApiStatusError } from '@owlmeans/api'
import {
  ConnectHarness, ConnectLlm, ConnectTarget, FileOperationKind, FileWriteBuild, FileWriteState, VIABLE_USER_STORY_TYPE, WorkloadKind, type ConnectGitState, type ConnectProductionDomain,
  type ConnectProjectBranding, type ConnectProjectConfig, type ConnectSlotView,
} from '@owlmeans/viable-common'
import { catalogue } from '../src/tools/catalogue.js'
import { ToolHostKind } from '../src/tools/consts.js'
import {
  APP_GRANT_ACTIONS, APP_GROUP_ACTIONS, APP_ORGANIZATION_ACTIONS, APP_USER_ACTIONS, DOMAIN_ACTIONS, FILE_READ_CAP,
  PREVIEW_ACTIONS, PRODUCTION_ACTIONS,
} from '../src/tools/consts.local.js'
import { platformPresentation } from '../src/tools/profile/presentation/platform.js'
import type { ToolDeps, ToolHost } from '../src/tools/types.js'

/**
 * Every result below is the one the TOOL ITSELF produced: the catalogue's `run` is called against a
 * connector answering each platform call with a fixture, so a presenter is checked against the
 * structured result as it really leaves the tool — not against a hand-written copy of it.
 */

const SCOPE_TOOLS = [
  'project_settings', 'update_project_settings', 'set_platform_credit', 'project_configuration',
  'update_project_configuration', 'recollect_configuration', 'organization_branding', 'update_organization_branding',
  'backfill_project_branding', 'list_access_tokens', 'revoke_access_token', 'privacy_choices',
  'withdraw_marketing_consent', 'pickup_intent', 'create_project_with_files', 'list_materials', 'read_material',
  'attach_card_files', 'card_materials', 'remove_card_file', 'modify_project_with_files', 'steer_agent_with_files',
  'list_files', 'read_file', 'write_file', 'delete_file', 'file_operation_status',
  'preview_control', 'project_apps', 'restart_project_app', 'add_app', 'add_area', 'bind_area',
  'project_structure', 'update_project_structure', 'accept_project_structure', 'git_status', 'git_history', 'git_commit', 'git_discard', 'git_revert', 'connect_github',
  'publish_to_github', 'github_sync', 'disconnect_github', 'github_repositories', 'link_github_origin',
  'production_status', 'publish_production', 'production_control', 'custom_domain', 'production_auth',
  'set_production_redirects', 'app_users', 'manage_app_user', 'app_permissions', 'set_app_permission_default',
  'app_grants', 'manage_app_grant', 'app_organizations', 'manage_app_organization', 'app_groups', 'manage_app_group',
]

/** The split bases and every action their variants fix — each one must have a case below. */
const SPLIT_ACTIONS: Record<string, readonly string[]> = {
  custom_domain: DOMAIN_ACTIONS,
  preview_control: PREVIEW_ACTIONS,
  production_control: PRODUCTION_ACTIONS,
  manage_app_user: APP_USER_ACTIONS,
  manage_app_grant: APP_GRANT_ACTIONS,
  manage_app_organization: APP_ORGANIZATION_ACTIONS,
  manage_app_group: APP_GROUP_ACTIONS,
}

/** Never in a presented result. */
const FORBIDDEN = /entityId|createdAt|updatedAt|namespace|secretValue/

const host: ToolHost = {
  kind: ToolHostKind.Stdio,
  target: ConnectTarget.Cloud,
  llm: ConnectLlm.Cloud,
  harness: ConnectHarness.ClaudeCode,
  hasExecutor: true,
}

/** A connector whose every member, at any depth, answers the fixture named by its dotted path. */
const fakeApi = (answers: Record<string, unknown>): unknown => {
  const node = (path: string[]): unknown => new Proxy(() => undefined, {
    get: (_target, prop) => typeof prop === 'string' && prop !== 'then' ? node([...path, prop]) : undefined,
    apply: async () => {
      const key = path.join('.')
      if (!(key in answers)) throw new Error(`unexpected platform call ${key}`)
      // A fixture that is an error is the call's refusal — a 404 naming no incident is an older platform.
      if (answers[key] instanceof Error) throw answers[key]

      return answers[key]
    },
  })

  return node([])
}

const depsOf = (answers: Record<string, unknown>): ToolDeps => ({
  host,
  api: fakeApi(answers),
  session: async () => ({ session: { id: 's1' } }),
  currentSession: () => null,
  attached: () => 'p1',
  attach: () => undefined,
  log: () => undefined,
  notify: () => undefined,
}) as unknown as ToolDeps

const toolNamed = (name: string) => {
  const tool = catalogue.find(entry => entry.name === name)
  if (tool == null) throw new Error(`no tool ${name}`)

  return tool
}

// --- fixtures (shapes from the platform's own views; a few deliberately carry what must not leak) ---

const SETTINGS: ConnectProjectBranding = {
  copyright: '© 2026 Acme Ltd', organizationName: 'Acme Ltd', termsUrl: '/terms', privacyUrl: '/privacy',
  googleTag: 'GTM-ABC1234', credit: { hidden: false, requested: true, entitled: false },
}

const CONFIG = {
  scope: WorkloadKind.Ephemeral,
  // A backend `value` never comes from the platform; it is here to prove none would be echoed.
  backend: [{ name: 'PAYMENT_API_KEY', set: true, value: 'key_live_LEAK' }, { name: 'SMTP_PASSWORD', set: false }],
  frontend: [{ name: 'PUBLIC_MAP_KEY', set: true, value: 'pk_map_123' }, { name: 'PUBLIC_SITE', set: false, value: '' }],
} as unknown as ConnectProjectConfig

const TOKENS = {
  items: [
    {
      id: 'tok-1', name: 'laptop', display: 'vib_ab12…', scopes: ['connect'], oauth: false,
      createdAt: '2026-09-01T10:00:00.000Z', lastUsedAt: '2026-10-30T08:00:00.000Z', expiresAt: '2027-09-01T10:00:00.000Z',
    },
    {
      id: 'tok-2', name: 'Claude', display: 'vib_cd34…', scopes: ['mcp'], oauth: true,
      createdAt: '2026-08-01T10:00:00.000Z', revokedAt: '2026-08-02T10:00:00.000Z',
    },
  ],
}

const PRIVACY = {
  pending: true,
  items: [
    { key: 'marketing.email', group: 'marketing', mode: 'opt-in', granted: true, status: 'current', decidedAt: '2026-07-01T00:00:00.000Z' },
    { key: 'data.profiling', group: 'data', mode: 'opt-out', granted: false, status: 'new' },
  ],
}

const APPS = {
  projectId: 'p1', local: false, recorded: true,
  apps: [
    { name: 'main', mount: '', areas: ['guest', 'user'], main: true, url: 'https://shop-p1.preview.owlmeans.app/', build: 'ok', backend: 'running' },
    {
      name: 'admin', mount: 'admin', areas: ['admin'], main: false, url: 'https://shop-p1.preview.owlmeans.app/admin',
      build: 'ok', backend: 'crashed', cause: 'TypeError: x is undefined\n    at boot (/var/sandbox/sources/admin-api/node_modules/rollup.js:1:1)', causeKind: 'start',
    },
  ],
  worker: { phase: 'running' },
}

const STACKED_WARNING = 'Build failed: cannot resolve ./missing\n    at resolve (/var/sandbox/node_modules/rollup/dist/rollup.js:10:3)'
  + '\n    at build (/var/sandbox/node_modules/rollup/dist/rollup.js:20:5)'

/** A write the platform started, and the same one saved — as `connect.files.write` and `.operation` answer them. */
const OPERATION = {
  operation: 'op7Kq2', kind: FileOperationKind.Write, path: 'sources/web/src/a.ts', state: FileWriteState.Queued,
  updatedAt: '2026-12-22T10:00:00.000Z',
}
const SAVED = { ...OPERATION, state: FileWriteState.Saved, written: true, build: FileWriteBuild.Built }

const SLOT = {
  id: 'slot-7f3a', kind: 'ephemeral', status: 'ready', slug: 'shop-p1', host: 'shop-p1.preview.owlmeans.app',
  projectId: 'p1', initialized: true, buildWarning: STACKED_WARNING,
  namespace: 'vib-slot-ns', workload: 'slot-7f3a-deploy',
} as unknown as ConnectSlotView

const COMMIT = {
  hash: 'abcdef1234567890', shortHash: 'abcdef1', subject: 'feat: shop', authorName: 'Octo', authorEmail: 'octo@example.com',
  committedAt: '2026-10-02T09:30:00.000Z',
}

const CONNECTION = {
  projectId: 'p1', githubLogin: 'octo', repoFullName: 'octo/shop', repoUrl: 'https://github.com/octo/shop',
  status: 'published', connectedAt: '2026-10-01T00:00:00.000Z',
}

const STATE: ConnectGitState = {
  connection: CONNECTION,
  git: {
    initialized: true, branch: 'main', dirty: true, changedFiles: 3, remoteUrl: 'https://github.com/octo/shop.git',
    ahead: 1, behind: 0, head: COMMIT,
    files: [{ path: 'src/a.ts', status: 'M' }, { path: 'src/b.ts', status: '??' }],
  },
}

const PENDING_DOMAIN: ConnectProductionDomain = {
  generatedHost: 'shop-acme.owlmeans.app', customDomain: 'shop.example.com', status: 'pending_validation',
  cnameTarget: 'cname.owlmeans.link', dcvName: '_acme-challenge.shop.example.com',
  dcvValue: 'shop.example.com.dcv.owlmeans.link', hostnameStatus: 'pending', sslStatus: 'pending_validation',
}

const LINKED_DOMAIN: ConnectProductionDomain = {
  ...PENDING_DOMAIN, status: 'linked', verifiedAt: '2026-10-20T12:00:00.000Z', hostnameStatus: 'active', sslStatus: 'active',
}

const PRODUCTION_WORKLOAD = {
  id: 'prod-1', kind: 'production', status: 'live', slug: 'shop', namespace: 'vib-prod-ns',
}

const USER = {
  profileId: 'shop:abc', email: 'ann@example.com', name: 'Ann', role: 'user', grantCount: 2, home: 'acme',
  memberships: [{ entitySlug: 'acme', title: 'Acme', owner: true, groups: ['editors'], home: true }],
  entityId: 'ent-0001',
}

const MEMBER = { profileId: 'shop:abc', email: 'ann@example.com', owner: false, groups: ['editors'], entityId: 'ent-0001' }

const GROUP = {
  entitySlug: 'acme', key: 'editors', title: 'Editors', members: 2, entityId: 'ent-0001',
  bundles: [{ permissions: ['post--edit'] }, { filter: { areas: ['operator', null], managed: false } }],
}

const GRANT = {
  profileId: 'shop:abc', clientId: 'client-record-9', permission: 'post--edit', mode: 'blanket', origin: 'direct',
  entitySlug: 'acme',
}

interface Case {
  tool: string
  args: Record<string, unknown>
  answers: Record<string, unknown>
  /** What else the presented value must (not) say — beyond validating against the schema. */
  check?: (presented: Record<string, unknown>, json: string) => void
  /** A result the tool marks as an error but still structures (a refused sync). */
  isError?: boolean
}

/** Files on this machine for `create_project_with_files` — the tool reads the disk itself. */
const MATERIALS_DIR = mkdtempSync(join(tmpdir(), 'viable-sdk-presentation-'))
writeFileSync(join(MATERIALS_DIR, 'brief.md'), '# A bakery shop')

const CREATED = {
  project: { id: 'p1', name: 'Bakery', alias: 'bakery', status: 'draft', description: 'A bakery shop.' },
  agent: { locked: false, lockedAt: '2026-11-10T10:00:00.000Z' },
  session: { id: 'sess-1', target: ConnectTarget.Cloud, llm: ConnectLlm.Cloud, status: 'open', pending: 0 },
  updatedAt: '2026-11-10T10:00:00.000Z',
}

const CATALOGUE = {
  state: 'drafting', files: 1, bytes: 15, rejected: 1,
  entries: [
    {
      path: 'brief.md', name: 'brief.md', size: 15, mime: 'text/markdown', kind: 'text', digest: 'ab12', status: 'catalogued',
      purpose: 'specification', description: 'The brief.', transcript: 'docs/materials/transcripts/brief.md.md',
      // A row's platform keys must never be echoed, even if a platform sent them.
      createdAt: '2026-11-10T10:00:00.000Z', entityId: 'org-1',
    },
    { path: 'tool.exe', name: 'tool.exe', size: 4, status: 'rejected', reason: 'executable' },
  ],
}

/** A planned user story whose text points at a page — the card the card-file tools name. */
const CARD = {
  id: 'c1', kind: 'card', type: VIABLE_USER_STORY_TYPE, code: 'US-1', parent: 'p1', parents: ['p1'], title: 'Checkout',
  description: 'As https://example.com/checkout shows.', status: 'planned', intrinsic: 'planned', fields: {}, seq: 1, head: 1,
}

/** A card's batch as the platform views it — with what must never be echoed (ids, owner, the rows' platform keys). */
const BATCH = {
  id: 'b1', kind: 'card', ownerId: 'c1', state: 'sealed', readReferences: true, files: 1, bytes: 15, rejected: 1,
  links: { links: 1, files: 1, bytes: 30, rejected: 0 },
  entries: [
    {
      path: 'shots/cart.png', name: 'cart.png', size: 15, status: 'received', kind: 'image',
      batch: { kind: 'card', id: 'b1' }, createdAt: '2026-11-29T10:00:00.000Z', entityId: 'org-1',
    },
    { path: 'tool.exe', name: 'tool.exe', size: 4, status: 'rejected', reason: 'executable' },
  ],
  ledger: {
    version: 1,
    links: [{ id: 'l1', url: 'https://example.com/checkout', normalized: 'x', intents: ['content'], own: true, origin: 'card', status: 'fetched', folder: 'links/01-checkout', files: 1 }],
    research: [], packages: [],
  },
  generated: [{ path: 'docs/materials/cards/US-1/references/checkout.md', title: 'Checkout page', kind: 'reference-summary' }],
}

const CARD_ANSWERS = { 'planning.cards.load': CARD, 'planning.cards.list': { items: [CARD], total: 1, page: 0 } }

const SHOT = [{ index: 0, path: 'brief.md', files: [{ id: 'f1', path: 'brief.md', name: 'brief.md', size: 15, status: 'accepted', kind: 'text' }] }]

/** A new project waiting at its structure step — with what must never be echoed (the record's internals). */
const STRUCTURE_VIEW = {
  projectId: 'p1', origin: 'creation', status: 'awaiting', revision: 2,
  choice: { stack: 'owlmeans-fullstack-ts', blueprint: 'game', case: 'online-turn' },
  suggestion: { choice: { blueprint: 'web' }, rationale: 'The description reads as a portal.' },
  structure: {
    areas: [{ key: 'guest', kind: 'guest', segment: '' }, { key: 'user', kind: 'user', segment: 'app' }],
    parts: [
      { name: 'common', kind: 'common', dependsOn: [], purpose: 'Shared contracts.' },
      { name: 'main', kind: 'pair', mount: '', index: 0, areas: ['guest', 'user'], dependsOn: ['common'], purpose: 'The game.' },
    ],
  },
  proposal: {
    structure: { areas: [], parts: [] }, rationale: 'A league needs a worker.',
    changes: [{ op: 'add', part: 'league', to: 'worker' }],
  },
  issues: [{ code: 'part-unknown', message: 'The part "league" depends on "x", which the structure does not have.' }],
  kinds: ['pair'], ideas: ['Weekly leagues'], round: 2, entityId: 'org-1',
}

const CASES: Case[] = [
  // a project's structure step
  {
    tool: 'project_structure', args: {}, answers: { 'project.structure': STRUCTURE_VIEW },
    check: (presented, json) => {
      // The choice in the wire's words (`CatalogueChoice`): the blueprint and its case, no stack.
      expect([presented.blueprint, presented.case, presented.revision, (presented.parts as unknown[]).length, presented.ideas])
        .toEqual(['game', 'online-turn', 2, 2, 1])
      expect(presented.suggestion).toEqual({ blueprint: 'web', rationale: 'The description reads as a portal.' })
      expect(Object.keys(presented)).not.toContain('stack')
      expect(json).not.toContain('owlmeans-fullstack-ts')
      expect(presented.advice).toEqual({ rationale: 'A league needs a worker.', changes: ['add league → worker'] })
      expect(json).not.toContain('org-1')
      expect(json).not.toContain('round')
    },
  },
  {
    tool: 'update_project_structure', args: { revision: 2, advise: true, confirm: true },
    answers: { 'project.submitStructure': { ...STRUCTURE_VIEW, status: 'advising', revision: 3 } },
    check: presented => expect([presented.status, presented.revision]).toEqual(['advising', 3]),
  },
  {
    tool: 'accept_project_structure', args: { revision: 2, blueprint: 'game', case: 'online-turn', agreed: true },
    answers: { 'project.acceptStructure': { ...STRUCTURE_VIEW, status: 'specifying', revision: 3 } },
    check: presented => expect([presented.status, presented.revision, presented.blueprint]).toEqual(['specifying', 3, 'game']),
  },

  // a new project's files
  {
    tool: 'create_project_with_files', args: { prompt: 'A bakery shop', paths: [join(MATERIALS_DIR, 'brief.md')] },
    answers: {
      // Every creation stops at its structure step: the create with the choice, the files announced beside it.
      'project.createWithChoice': CREATED,
      'materials.upload': [{
        index: 0, path: 'brief.md',
        files: [{ id: 'f1', path: 'brief.md', name: 'brief.md', size: 15, status: 'accepted', kind: 'text', digest: 'ab12' }],
      }],
      'materials.seal': { id: 'p1', status: 'sealed' },
    },
    check: presented => {
      expect([presented.files, presented.pending, presented.sealed]).toEqual([[{ path: 'brief.md', status: 'accepted' }], false, true])
      expect((presented.project as Record<string, unknown>).id).toBe('p1')
    },
  },
  {
    tool: 'list_materials', args: {}, answers: { 'materials.catalogue': CATALOGUE },
    check: presented => {
      expect([presented.state, presented.files, presented.rejected]).toEqual(['drafting', 1, 1])
      expect((presented.entries as Array<Record<string, unknown>>).map(entry => [entry.path, entry.purpose ?? null, entry.reason ?? null]))
        .toEqual([['brief.md', 'specification', null], ['tool.exe', null, 'executable']])
    },
  },
  {
    // A project created from its references: the ledger and the generated documents presented compactly.
    tool: 'list_materials', args: {}, answers: {
      'materials.catalogue': {
        ...CATALOGUE,
        references: {
          version: 1,
          links: [{ id: 'l1', url: 'https://example.com/pricing.md', normalized: 'x', intents: ['content'], own: true,
            origin: 'prompt', status: 'fetched', folder: 'links/01-pricing', files: 1, docs: ['docs/materials/references/a/summary.md'] }],
          research: [{ id: 'r1', query: 'lead scoring', origin: 'prompt', status: 'researched', doc: 'docs/materials/research/a.md', sources: 3 }],
          packages: [{ name: 'loadsh', origin: 'prompt', verdict: 'suspicious', lookalikeOf: 'lodash', status: 'refused' }],
        },
        generated: [{ path: 'docs/materials/research/a.md', title: 'Lead scoring', kind: 'research' }],
      },
    },
    check: presented => {
      expect(presented.references).toEqual({
        links: [{ url: 'https://example.com/pricing.md', status: 'fetched', folder: 'links/01-pricing', files: 1, docs: ['docs/materials/references/a/summary.md'] }],
        research: [{ query: 'lead scoring', status: 'researched', doc: 'docs/materials/research/a.md', sources: 3 }],
        packages: [{ name: 'loadsh', status: 'refused', verdict: 'suspicious', lookalikeOf: 'lodash' }],
      })
      expect(presented.generated).toEqual([{ path: 'docs/materials/research/a.md', title: 'Lead scoring', kind: 'research' }])
    },
  },
  {
    tool: 'list_materials', args: {}, answers: { 'materials.catalogue': { state: null, files: 0, bytes: 0, rejected: 0, entries: [] } },
    check: presented => expect([presented.state, presented.entries]).toEqual([null, []]),
  },
  {
    tool: 'read_material', args: { path: 'brief.md' },
    answers: { 'materials.read': { path: 'brief.md', source: 'transcript', text: '# A bakery shop', length: 15 } },
    check: presented => expect(presented).toEqual({ projectId: 'p1', path: 'brief.md', source: 'transcript', length: 15, truncated: false }),
  },
  {
    tool: 'read_material', args: { path: 'logo.png' },
    answers: { 'materials.read': { path: 'logo.png', source: null, text: '', length: 0 } },
    check: presented => expect(presented.source).toBeNull(),
  },
  // a work card's files, and a request's or a steering message's
  {
    tool: 'attach_card_files', args: { card: 'US-1', paths: [join(MATERIALS_DIR, 'brief.md')] },
    answers: {
      ...CARD_ANSWERS, 'batches.open': { ...BATCH, state: 'open', entries: [] }, 'batches.upload': SHOT,
      'batches.seal': { id: 'b1', status: 'sealed' }, 'batches.view': BATCH,
    },
    check: (presented, json) => {
      expect([presented.card, presented.files, presented.pending, presented.sealed])
        .toEqual([{ id: 'c1', code: 'US-1' }, [{ path: 'brief.md', status: 'accepted' }], false, true])
      expect(json).not.toContain('ownerId')
      expect(json).not.toContain('org-1')
    },
  },
  {
    tool: 'card_materials', args: { card: 'US-1' }, answers: { ...CARD_ANSWERS, 'cards.materials.get': { batch: BATCH } },
    check: presented => {
      const batch = presented.batch as Record<string, unknown>
      expect([batch.state, batch.readReferences, batch.files, batch.rejected]).toEqual(['sealed', true, 1, 1])
      expect((batch.entries as Array<Record<string, unknown>>).map(entry => [entry.path, entry.reason ?? null]))
        .toEqual([['shots/cart.png', null], ['tool.exe', 'executable']])
      expect((batch.references as Record<string, unknown[]>).links).toEqual([{ url: 'https://example.com/checkout', status: 'fetched', folder: 'links/01-checkout', files: 1 }])
      expect(batch.generated).toEqual([{ path: 'docs/materials/cards/US-1/references/checkout.md', title: 'Checkout page', kind: 'reference-summary' }])
    },
  },
  {
    tool: 'card_materials', args: { card: 'US-1' }, answers: { ...CARD_ANSWERS, 'cards.materials.get': { batch: null } },
    check: presented => expect(presented).toEqual({ projectId: 'p1', card: { id: 'c1', code: 'US-1' }, batch: null }),
  },
  {
    tool: 'remove_card_file', args: { card: 'US-1', path: 'shots/cart.png', confirm: true },
    answers: {
      ...CARD_ANSWERS, 'cards.materials.get': { batch: BATCH }, 'batches.open': { ...BATCH, state: 'open' },
      'batches.state': { id: 'b1', status: 'open', files: [{ id: 'f9', path: 'shots/cart.png', name: 'cart.png', size: 15, status: 'accepted' }] },
      'batches.remove': { id: 'b1', status: 'open', files: [] }, 'batches.seal': { id: 'b1', status: 'sealed' },
      'batches.view': { ...BATCH, files: 0, entries: [{ ...BATCH.entries[0], status: 'removed' }, BATCH.entries[1]] },
    },
    check: presented => expect([presented.removed, (presented.batch as Record<string, unknown>).files]).toEqual(['shots/cart.png', 0]),
  },
  {
    tool: 'modify_project_with_files', args: { prompt: 'The cart looks broken', paths: [join(MATERIALS_DIR, 'brief.md')] },
    answers: {
      'batches.open': { ...BATCH, id: 'r1', kind: 'request', ownerId: 'r1', state: 'open', entries: [] }, 'batches.upload': SHOT,
      'batches.seal': { id: 'r1', status: 'sealed' }, 'project.requestWithMaterials': { kind: 'fix' }, 'project.status': CREATED,
    },
    check: presented => {
      expect([presented.files, (presented.request as Record<string, unknown>).kind]).toEqual([[{ path: 'brief.md', status: 'accepted' }], 'fix'])
      expect((presented.project as Record<string, unknown>).id).toBe('p1')
    },
  },
  {
    tool: 'steer_agent_with_files', args: { prompt: 'Like this screenshot', paths: [join(MATERIALS_DIR, 'brief.md')] },
    answers: {
      'batches.open': { ...BATCH, id: 's1', kind: 'steer', ownerId: 's1', state: 'open', entries: [] }, 'batches.upload': SHOT,
      'batches.seal': { id: 's1', status: 'sealed' }, 'project.steerWithMaterials': { queued: true, id: 'msg-1' },
    },
    check: (presented, json) => {
      expect(presented).toEqual({ projectId: 'p1', queued: true, files: [{ path: 'brief.md', status: 'accepted' }], pending: false })
      expect(json).not.toContain('msg-1')
    },
  },
  // settings, configuration, branding
  {
    tool: 'project_settings', args: {}, answers: { projectBranding: SETTINGS },
    check: presented => expect(presented).toEqual({ projectId: 'p1', settings: SETTINGS }),
  },
  {
    tool: 'project_settings', args: { scope: 'production' },
    answers: { projectBranding: { ...SETTINGS, credit: undefined } },
    check: presented => expect(presented.scope).toBe('production'),
  },
  { tool: 'update_project_settings', args: { copyright: '© 2027 Acme' }, answers: { saveProjectBranding: SETTINGS } },
  {
    tool: 'update_project_settings', args: { useOrganizationDefaults: true, scope: 'production' },
    answers: { copyOrganizationBranding: SETTINGS },
  },
  { tool: 'set_platform_credit', args: { hidden: true }, answers: { setPlatformCredit: SETTINGS } },
  {
    tool: 'project_configuration', args: {}, answers: { 'config.get': CONFIG },
    check: (presented, json) => {
      expect(json).not.toContain('key_live_LEAK')
      expect((presented.configuration as { backend: unknown[] }).backend)
        .toEqual([{ name: 'PAYMENT_API_KEY', set: true }, { name: 'SMTP_PASSWORD', set: false }])
      // A frontend value is public — it is built into the pages — and stays.
      expect(json).toContain('pk_map_123')
    },
  },
  {
    tool: 'update_project_configuration', args: { backend: { PAYMENT_API_KEY: 'key_live_NEW' } },
    answers: { 'config.save': CONFIG },
    check: (_presented, json) => expect(json).not.toContain('key_live_'),
  },
  { tool: 'recollect_configuration', args: {}, answers: { 'config.recollect': { ...CONFIG, scope: WorkloadKind.Production } } },
  {
    tool: 'organization_branding', args: {},
    answers: { 'account.branding.get': { organizationName: 'Acme Ltd', copyright: '© Acme' } },
  },
  {
    tool: 'update_organization_branding', args: { copyright: '© Acme 2027' },
    answers: { 'account.branding.save': { organizationName: 'Acme Ltd', copyright: '© Acme 2027' } },
  },
  { tool: 'backfill_project_branding', args: {}, answers: { 'account.branding.backfill': { projects: 3 } } },
  { tool: 'backfill_project_branding', args: {}, answers: { 'account.branding.backfill': { projects: 0 } } },

  // the account
  {
    tool: 'list_access_tokens', args: {}, answers: { 'account.tokens.list': TOKENS },
    check: presented => expect((presented.tokens as unknown[])[0]).toEqual({
      id: 'tok-1', name: 'laptop', display: 'vib_ab12…', scopes: ['connect'], oauth: false, revoked: false,
      created: '2026-09-01', lastUsed: '2026-10-30', expires: '2027-09-01',
    }),
  },
  { tool: 'list_access_tokens', args: {}, answers: { 'account.tokens.list': { items: [] } } },
  {
    tool: 'revoke_access_token', args: { tokenId: 'tok-1', confirm: true }, answers: { 'account.tokens.revoke': { id: 'tok-1' } },
    check: presented => expect(presented).toEqual({ tokenId: 'tok-1' }),
  },
  { tool: 'privacy_choices', args: {}, answers: { 'account.privacy.status': PRIVACY } },
  {
    tool: 'withdraw_marketing_consent', args: { keys: ['marketing.email'] },
    answers: { 'account.privacy.withdraw': { pending: false, items: [] } },
  },
  {
    tool: 'withdraw_marketing_consent', args: { all: true },
    answers: { 'account.privacy.status': { pending: false, items: [{ ...PRIVACY.items[1] }] } },
    check: presented => expect(presented).toEqual({ withdrawn: [] }),
  },
  {
    tool: 'pickup_intent', args: { code: 'ref-1' }, answers: { 'account.intent.pickup': { prompt: 'A bakery shop' } },
    check: presented => expect(presented).toEqual({ prompt: 'A bakery shop' }),
  },

  // files and the preview
  {
    tool: 'list_files', args: {}, answers: { 'files.list': ['sources/web/src/index.tsx', 'sources/api/src/index.ts'] },
    check: presented => expect(presented.kind).toBe('sources'),
  },
  { tool: 'list_files', args: {}, answers: { 'files.list': [] } },
  {
    tool: 'list_files', args: { kind: 'meta', category: 'ba' }, answers: { 'files.meta': ['sources/web/src/home.ba.md'] },
    check: presented => expect([presented.kind, presented.category]).toEqual(['meta', 'ba']),
  },
  { tool: 'list_files', args: { kind: 'stories' }, answers: { 'files.meta': ['.viable/stories/s1.story.md'] } },
  {
    tool: 'read_file', args: { path: 'sources/web/src/index.tsx' },
    answers: { 'files.get': { path: 'sources/web/src/index.tsx', content: 'export {}' } },
    check: presented => expect(presented).toEqual({ projectId: 'p1', path: 'sources/web/src/index.tsx', length: 9, truncated: false }),
  },
  {
    tool: 'read_file', args: { path: 'docs/big.md' },
    answers: { 'files.get': { path: 'docs/big.md', content: 'x'.repeat(FILE_READ_CAP + 1) } },
    check: presented => expect(presented.truncated).toBe(true),
  },
  {
    tool: 'write_file', args: { path: 'sources/web/src/a.ts', content: 'export const a = 1' },
    answers: { 'files.write': OPERATION, 'files.operation': SAVED },
    check: presented => expect(presented).toEqual({ projectId: 'p1', path: 'sources/web/src/a.ts', previewRebuilt: true }),
  },
  {
    tool: 'write_file', args: { path: 'sources/web/src/a.ts', content: 'broken' },
    answers: {
      'files.write': OPERATION,
      'files.operation': { ...SAVED, build: FileWriteBuild.Failed, buildWarning: STACKED_WARNING },
    },
    check: presented => {
      expect(presented.previewRebuilt).toBe(false)
      expect(presented.buildWarning).toBe('Build failed: cannot resolve ./missing')
    },
  },
  {
    // An older platform: the released save, answered exactly as before.
    tool: 'write_file', args: { path: 'sources/web/src/a.ts', content: 'export const a = 1' },
    answers: { 'files.write': new ApiStatusError(404), 'files.save': { path: 'sources/web/src/a.ts' } },
    check: presented => expect(presented).toEqual({ projectId: 'p1', path: 'sources/web/src/a.ts', previewRebuilt: true }),
  },
  {
    tool: 'write_file', args: { path: 'sources/web/src/a.ts', content: 'export const a = 1' },
    answers: { 'files.write': OPERATION, 'files.operation': { ...OPERATION, state: FileWriteState.Lost, written: true } },
    check: presented => expect(presented).toEqual({
      projectId: 'p1', path: 'sources/web/src/a.ts', previewRebuilt: false, state: 'lost', operation: 'op7Kq2', written: true,
    }),
  },
  {
    tool: 'delete_file', args: { path: 'sources/web/src/a.ts', confirm: true },
    answers: { 'files.removal': { ...OPERATION, kind: FileOperationKind.Delete }, 'files.operation': { ...SAVED, kind: FileOperationKind.Delete } },
  },
  {
    tool: 'delete_file', args: { path: 'sources/web/src/a.ts', confirm: true },
    answers: { 'files.removal': new ApiStatusError(404), 'files.remove': { path: 'sources/web/src/a.ts' } },
  },
  {
    tool: 'file_operation_status', args: { operation: 'op7Kq2', wait: 20 },
    answers: { 'files.operation': { ...SAVED, build: FileWriteBuild.Failed, buildWarning: STACKED_WARNING } },
    check: presented => expect(presented).toEqual({
      projectId: 'p1', operation: 'op7Kq2', state: 'saved', kind: 'write', path: 'sources/web/src/a.ts', written: true,
      previewRebuilt: false, buildWarning: 'Build failed: cannot resolve ./missing',
    }),
  },
  {
    tool: 'file_operation_status', args: { operation: 'op7Kq2' },
    answers: { 'files.operation': { ...OPERATION, state: FileWriteState.Building, written: true } },
    check: presented => expect(presented).toEqual({
      projectId: 'p1', operation: 'op7Kq2', state: 'building', kind: 'write', path: 'sources/web/src/a.ts', written: true,
    }),
  },
  {
    tool: 'file_operation_status', args: { operation: 'op7Kq2' },
    answers: { 'files.operation': { ...OPERATION, state: FileWriteState.Failed, written: false, error: 'ContentRefused|||content-refused:gambling|||' } },
    check: (presented, json) => {
      expect(presented).toEqual({ projectId: 'p1', operation: 'op7Kq2', state: 'failed', kind: 'write', path: 'sources/web/src/a.ts', written: false })
      expect(json).not.toContain('content-refused')
    },
  },
  {
    tool: 'file_operation_status', args: { operation: 'op7Kq2' },
    answers: { 'files.operation': { operation: 'op7Kq2', state: FileWriteState.Expired } },
    check: presented => expect(presented).toEqual({ projectId: 'p1', operation: 'op7Kq2', state: 'expired' }),
  },
  ...PREVIEW_ACTIONS.map((action): Case => ({
    tool: 'preview_control', args: { action },
    answers: { [`sandbox.${action === 'start' ? 'run' : action}`]: SLOT },
    check: (presented, json) => {
      expect(presented.preview).toEqual({
        status: 'ready', url: 'https://shop-p1.preview.owlmeans.app', initialized: true,
        warnings: ['Build failed: cannot resolve ./missing'],
      })
      for (const internal of ['slot-7f3a', 'vib-slot-ns', 'rollup.js', '/var/sandbox']) expect(json).not.toContain(internal)
    },
  })),

  // a project's applications
  {
    tool: 'project_apps', args: {}, answers: { 'project.apps': APPS },
    check: (presented, json) => {
      expect(presented.apps).toEqual([
        { name: 'main', path: '/', areas: ['guest', 'user'], main: true, url: 'https://shop-p1.preview.owlmeans.app/', interface: 'ok', server: 'running' },
        {
          name: 'admin', path: '/admin', areas: ['admin'], main: false, url: 'https://shop-p1.preview.owlmeans.app/admin',
          interface: 'ok', server: 'crashed', cause: 'TypeError: x is undefined',
        },
      ])
      expect([presented.recorded, presented.local, presented.worker]).toEqual([true, false, 'running'])
      for (const internal of ['/var/sandbox', 'rollup.js']) expect(json).not.toContain(internal)
    },
  },
  {
    tool: 'project_apps', args: {}, answers: { 'project.apps': { projectId: 'p1', local: false, recorded: false, apps: [{ name: 'main', mount: '', areas: ['guest', 'user', 'admin', 'operator'], main: true }] } },
    check: presented => expect([presented.recorded, (presented.apps as unknown[]).length]).toEqual([false, 1]),
  },
  {
    tool: 'restart_project_app', args: { app: 'admin' }, answers: { 'sandbox.restartApp': APPS },
    check: presented => expect([presented.restarted, (presented.apps as unknown[]).length]).toEqual(['admin', 2]),
  },
  {
    tool: 'add_app', args: { name: 'partners', newArea: { key: 'partner-portal', kind: 'user' } },
    answers: { 'apps.add': { ...APPS, summary: 'Added the app "partners".', warnings: ['the topology record could not be written'] } },
    check: presented => expect([presented.summary, presented.warnings, (presented.apps as unknown[]).length])
      .toEqual(['Added the app "partners".', ['the topology record could not be written'], 2]),
  },
  {
    tool: 'add_area', args: { key: 'field-ops', kind: 'operator' }, answers: { 'apps.addArea': { ...APPS, summary: 'Added the area "field-ops".' } },
    check: presented => expect([presented.summary, presented.warnings]).toEqual(['Added the area "field-ops".', undefined]),
  },
  {
    tool: 'bind_area', args: { area: 'user', app: 'admin' }, answers: { 'apps.bindArea': { ...APPS, summary: 'Moved the area "user".' } },
    check: presented => expect(presented.summary).toBe('Moved the area "user".'),
  },

  // git and GitHub
  {
    tool: 'git_status', args: {}, answers: { 'git.status': STATE },
    check: (presented, json) => {
      expect((presented.git as { head: unknown }).head).toEqual({
        hash: 'abcdef1234567890', shortHash: 'abcdef1', subject: 'feat: shop', author: 'Octo', date: '2026-10-02',
      })
      expect(presented.connection).toEqual({
        githubLogin: 'octo', status: 'published', repoFullName: 'octo/shop', repoUrl: 'https://github.com/octo/shop',
      })
      expect(json).not.toContain('octo@example.com')
    },
  },
  {
    tool: 'git_status', args: {}, answers: { 'git.status': { connection: null, git: null } },
    check: presented => expect(presented).toEqual({ projectId: 'p1', connection: null, git: null }),
  },
  {
    tool: 'git_status', args: {},
    answers: { 'git.status': { connection: CONNECTION, git: { ...STATE.git, initialized: false, head: null, remoteUrl: null, ahead: null, behind: null } } },
  },
  { tool: 'git_history', args: {}, answers: { 'git.log': [COMMIT, { ...COMMIT, hash: '1234567abcdef', shortHash: '1234567' }] } },
  { tool: 'git_history', args: {}, answers: { 'git.log': [] } },
  { tool: 'git_commit', args: { message: 'feat: more' }, answers: { 'git.commit': { commit: COMMIT } } },
  {
    tool: 'git_commit', args: { message: 'nothing' }, answers: { 'git.commit': { commit: null } },
    check: presented => expect(presented.commit).toBeNull(),
  },
  { tool: 'git_discard', args: { confirm: true }, answers: { 'git.discard': { ...STATE.git, dirty: false, changedFiles: 0, files: [] } } },
  {
    tool: 'git_revert', args: { hash: 'ABCDEF1', confirm: true },
    answers: { 'git.revert': { commit: COMMIT, dbWarning: 'column "price" no longer exists' } },
    check: presented => expect([presented.hash, presented.dbWarning]).toEqual(['abcdef1', 'column "price" no longer exists']),
  },
  { tool: 'git_revert', args: { hash: 'abcdef1', confirm: true }, answers: { 'git.revert': { commit: null, dbWarning: null } } },
  {
    tool: 'connect_github', args: {}, answers: { 'github.authorize': { authorizeUrl: 'https://github.com/login/oauth/authorize?x=1' } },
  },
  { tool: 'publish_to_github', args: { repoName: 'shop' }, answers: { 'github.publish': CONNECTION } },
  { tool: 'publish_to_github', args: { owner: 'octo', repo: 'shop' }, answers: { 'github.publish': { ...CONNECTION, repoUrl: undefined } } },
  { tool: 'github_sync', args: { direction: 'push' }, answers: { 'github.push': { status: 'ok', ahead: 0, behind: 0 } } },
  { tool: 'github_sync', args: { direction: 'pull' }, answers: { 'github.pull': { status: 'up-to-date', ahead: null, behind: null } } },
  {
    tool: 'github_sync', args: { direction: 'pull' }, isError: true,
    answers: { 'github.pull': { status: 'conflict', ahead: 1, behind: 2, message: 'CONFLICT (content): Merge conflict in src/a.ts' } },
  },
  {
    tool: 'disconnect_github', args: { confirm: true }, answers: { 'github.disconnect': { connection: null } },
    check: presented => expect(presented).toEqual({ projectId: 'p1', connection: null }),
  },
  {
    tool: 'github_repositories', args: {},
    answers: {
      'github.repos': {
        page: 1, hasMore: true,
        repos: [{
          fullName: 'octo/shop', name: 'shop', owner: 'octo', url: 'https://github.com/octo/shop', private: true,
          defaultBranch: 'main', updatedAt: '2026-10-29T00:00:00.000Z', archived: false, fork: false, sizeKb: 120,
          language: 'TypeScript',
        }],
      },
    },
  },
  {
    tool: 'github_repositories', args: { owner: 'octo', repo: 'shop', page: 2 },
    answers: { 'github.branches': { page: 2, hasMore: false, branches: [{ name: 'main', protected: true }] } },
    check: presented => expect([presented.owner, presented.repo, presented.repos]).toEqual(['octo', 'shop', undefined]),
  },
  { tool: 'link_github_origin', args: { owner: 'octo', repo: 'shop' }, answers: { 'github.link': { connection: CONNECTION } } },
  {
    tool: 'link_github_origin', args: { owner: 'octo', repo: 'shop', branch: 'dev' },
    answers: { 'github.link': { connection: { ...CONNECTION, status: 'connected' } } },
    check: presented => expect(presented.branch).toBe('dev'),
  },

  // production
  {
    tool: 'production_status', args: {}, answers: { 'production.status': { workload: PRODUCTION_WORKLOAD, domain: PENDING_DOMAIN } },
    check: (presented, json) => {
      expect(presented.site).toEqual({ status: 'live', url: 'https://shop-acme.owlmeans.app', warnings: [] })
      expect((presented.domain as { records: unknown[] }).records).toEqual([
        { type: 'CNAME', name: 'shop.example.com', value: 'cname.owlmeans.link', purpose: 'traffic', providerStatus: 'pending' },
        {
          type: 'CNAME', name: '_acme-challenge.shop.example.com', value: 'shop.example.com.dcv.owlmeans.link',
          purpose: 'certificate', providerStatus: 'pending_validation',
        },
      ])
      expect(json).not.toContain('prod-1')
    },
  },
  {
    tool: 'production_status', args: {}, answers: { 'production.status': { workload: null, domain: null } },
    check: presented => expect(presented).toEqual({ projectId: 'p1', site: null, domain: null }),
  },
  {
    tool: 'publish_production', args: { confirm: true },
    answers: { 'production.publish': { workload: { ...PRODUCTION_WORKLOAD, status: 'building', lastError: 'previous: oom' }, domain: LINKED_DOMAIN } },
    check: presented => expect((presented.site as { url: string }).url).toBe('https://shop.example.com'),
  },
  ...PRODUCTION_ACTIONS.map((action): Case => ({
    tool: 'production_control', args: { action },
    answers: { [`production.${action}`]: { workload: { ...PRODUCTION_WORKLOAD, status: action === 'stop' ? 'stopped' : 'deploying' }, domain: null } },
  })),
  {
    tool: 'custom_domain', args: { action: 'attach', domain: 'shop.example.com' },
    answers: { 'production.domain.attach': PENDING_DOMAIN },
  },
  {
    tool: 'custom_domain', args: { action: 'verify' }, answers: { 'production.domain.verify': LINKED_DOMAIN },
    check: presented => expect(presented.domain).toEqual({
      generatedHost: 'shop-acme.owlmeans.app', customDomain: 'shop.example.com', status: 'linked', verified: '2026-10-20',
      records: [],
    }),
  },
  {
    tool: 'custom_domain', args: { action: 'verify' },
    answers: { 'production.domain.verify': { ...PENDING_DOMAIN, status: 'error', message: 'CNAME not found' } },
  },
  {
    tool: 'custom_domain', args: { action: 'detach' },
    answers: { 'production.domain.detach': { generatedHost: 'shop-acme.owlmeans.app', status: 'none' } },
  },
  { tool: 'custom_domain', args: { action: 'detach' }, answers: { 'production.domain.detach': null } },
  {
    tool: 'production_auth', args: {},
    answers: {
      'production.auth': {
        clientId: 'shop-prod', issuerUrl: 'https://vib.owlmeans.org/oidc', secretSet: true,
        redirectUris: ['https://my.example.com/dispatcher'], generatedHost: 'shop-acme.owlmeans.app',
      },
    },
    check: presented => expect(presented.siteUrl).toBe('https://shop-acme.owlmeans.app'),
  },
  {
    tool: 'production_auth', args: {},
    answers: { 'production.auth': { clientId: '', issuerUrl: '', secretSet: false, redirectUris: [], generatedHost: '' } },
  },
  {
    tool: 'set_production_redirects', args: { redirects: ['https://my.example.com/dispatcher'] },
    answers: { 'production.setRedirects': { redirectUris: ['https://my.example.com/dispatcher'] } },
  },
  { tool: 'set_production_redirects', args: { redirects: [] }, answers: { 'production.setRedirects': { redirectUris: [] } } },

  // the generated application's sign-in
  {
    tool: 'app_users', args: {}, answers: { 'iam.users.list': { items: [USER] } },
    check: presented => expect((presented.users as Array<{ profileId: string }>)[0]?.profileId).toBe('shop:abc'),
  },
  {
    tool: 'app_users', args: { all: true }, answers: { 'iam.organizationUsers': { items: [USER, { profileId: 'x:1', role: 'admin', disabled: true }] } },
    check: presented => expect(presented.projectId).toBeUndefined(),
  },
  { tool: 'app_users', args: { scope: 'production' }, answers: { 'iam.users.list': { items: [], external: true } } },
  { tool: 'manage_app_user', args: { action: 'invite', email: 'ann@example.com' }, answers: { 'iam.users.invite': USER } },
  { tool: 'manage_app_user', args: { action: 'update', profileId: 'shop:abc', disabled: true }, answers: { 'iam.users.update': { ...USER, disabled: true } } },
  {
    tool: 'manage_app_user', args: { action: 'remove', profileId: 'shop:abc', confirm: true }, answers: { 'iam.users.remove': undefined },
    check: presented => expect(presented).toEqual({ projectId: 'p1', profileId: 'shop:abc', removed: true }),
  },
  {
    tool: 'app_permissions', args: {},
    answers: {
      'iam.permissions': {
        tenancy: { operators: true, users: false },
        items: [
          { name: 'post--edit', resource: 'post', action: 'edit', area: 'operator', defaultClass: 'member', entityScoped: true },
          { name: 'viable:staff', resource: 'viable:staff', managed: true },
        ],
      },
    },
  },
  {
    tool: 'set_app_permission_default', args: { permission: 'post--edit', defaultClass: 'owner' },
    answers: { 'iam.setDefault': { name: 'post--edit', resource: 'post', action: 'edit', defaultClass: 'owner' } },
  },
  {
    tool: 'app_grants', args: { profileId: 'shop:abc' },
    answers: {
      'iam.grants.list': {
        items: [GRANT, {
          profileId: 'shop:abc', clientId: 'client-record-9', permission: 'post--delete', origin: 'group',
          through: { entitySlug: 'acme', key: 'editors' }, restricted: true,
        }],
      },
    },
    check: (_presented, json) => expect(json).not.toContain('client-record-9'),
  },
  {
    tool: 'manage_app_grant', args: { action: 'assign', permission: 'post--edit', profileId: 'shop:abc', entitySlug: 'acme' },
    answers: { 'iam.grants.assign': GRANT },
    check: (_presented, json) => expect(json).not.toContain('client-record-9'),
  },
  {
    tool: 'manage_app_grant', args: { action: 'revoke', permission: 'post--edit', group: 'editors', entitySlug: 'acme', mode: 'inherit', scope: 'production' },
    answers: { 'iam.grants.revoke': undefined },
    check: presented => expect(presented.revoked).toEqual({ permission: 'post--edit', group: { entitySlug: 'acme', key: 'editors' }, mode: 'inherit' }),
  },
  {
    tool: 'app_organizations', args: {}, answers: { 'iam.organizations.list': { items: [{ entitySlug: 'acme', title: 'Acme', members: 3 }] } },
  },
  {
    tool: 'app_organizations', args: { entitySlug: 'acme' }, answers: { 'iam.organizations.members': { items: [MEMBER] } },
    check: presented => expect([presented.entitySlug, presented.organizations]).toEqual(['acme', undefined]),
  },
  {
    tool: 'manage_app_organization', args: { action: 'rename', entitySlug: 'acme', title: 'Acme Inc' },
    answers: { 'iam.organizations.update': { entitySlug: 'acme', title: 'Acme Inc', members: 3 } },
    check: presented => expect(presented.entitySlug).toBe('acme'),
  },
  {
    tool: 'manage_app_organization', args: { action: 'add-member', entitySlug: 'acme', email: 'bob@example.com', owner: true },
    answers: { 'iam.organizations.addMember': { ...MEMBER, profileId: 'shop:bob', owner: true } },
  },
  {
    tool: 'manage_app_organization', args: { action: 'update-member', entitySlug: 'acme', profileId: 'shop:abc', groups: ['editors'] },
    answers: { 'iam.organizations.updateMember': MEMBER },
  },
  {
    tool: 'manage_app_organization', args: { action: 'remove-member', entitySlug: 'acme', profileId: 'shop:abc' },
    answers: { 'iam.organizations.removeMember': undefined },
    check: presented => expect(presented).toEqual({ projectId: 'p1', entitySlug: 'acme', profileId: 'shop:abc', removed: true }),
  },
  { tool: 'app_groups', args: { entitySlug: 'acme' }, answers: { 'iam.groups.list': { items: [GROUP] } } },
  {
    tool: 'app_groups', args: { entitySlug: 'acme', group: 'editors' }, answers: { 'iam.groups.members': { items: [MEMBER] } },
    check: presented => expect([presented.group, presented.groups]).toEqual(['editors', undefined]),
  },
  { tool: 'manage_app_group', args: { action: 'create', entitySlug: 'acme', group: 'editors' }, answers: { 'iam.groups.ensure': GROUP } },
  {
    tool: 'manage_app_group', args: { action: 'update', entitySlug: 'acme', group: 'editors', bundles: [{ permissions: ['post--edit'] }] },
    answers: { 'iam.groups.update': GROUP },
  },
  {
    tool: 'manage_app_group', args: { action: 'delete', entitySlug: 'acme', group: 'editors', confirm: true },
    answers: { 'iam.groups.remove': undefined },
    check: presented => expect(presented).toEqual({ projectId: 'p1', entitySlug: 'acme', key: 'editors', deleted: true }),
  },
  {
    tool: 'manage_app_group', args: { action: 'add-members', entitySlug: 'acme', group: 'editors', profileIds: ['shop:abc'] },
    answers: { 'iam.groups.addMembers': undefined },
    check: presented => expect([presented.action, presented.profileIds]).toEqual(['add-members', ['shop:abc']]),
  },
  {
    tool: 'manage_app_group', args: { action: 'remove-members', entitySlug: 'acme', group: 'editors', profileIds: ['shop:abc'] },
    answers: { 'iam.groups.removeMembers': undefined },
  },
]

/** A tool's own structured result for a case — refusing a case whose run did not succeed. */
const structuredOf = async (entry: Case): Promise<object> => {
  const result = await toolNamed(entry.tool).run(entry.args, depsOf(entry.answers))
  expect([entry.tool, result.isError === true]).toEqual([entry.tool, entry.isError === true])
  if (result.structured == null) throw new Error(`${entry.tool} answered no structured result: ${result.text}`)

  return result.structured
}

const presentationOf = (tool: string) => {
  const entry = platformPresentation[tool]
  if (entry?.output == null || entry.present == null) throw new Error(`no presentation for ${tool}`)

  return { schema: z.object(entry.output).strict(), present: entry.present }
}

describe('viable-sdk — the platform tools\' listing presentation', () => {
  test('declares an output and a presenter for every platform-domain tool, and only for catalogue tools', () => {
    expect(Object.keys(platformPresentation).sort()).toEqual([...SCOPE_TOOLS].sort())
    for (const [name, entry] of Object.entries(platformPresentation)) {
      expect([name, catalogue.some(tool => tool.name === name)]).toEqual([name, true])
      expect([name, Object.keys(entry).sort()]).toEqual([name, ['output', 'present']])
      // What tools/list carries, converted as the MCP server converts it: an object, every part inline.
      const json = z.toJSONSchema(z.object(entry.output!), { target: 'draft-7', io: 'output' })
      expect([name, json.type, JSON.stringify(json).includes('$ref')]).toEqual([name, 'object', false])
    }
  })

  test('has a case for every action of every split base — a variant inherits its base\'s presenter', () => {
    for (const [tool, actions] of Object.entries(SPLIT_ACTIONS)) {
      const covered = new Set(CASES.filter(entry => entry.tool === tool).map(entry => entry.args.action))
      expect([tool, actions.filter(action => !covered.has(action))]).toEqual([tool, []])
    }
    expect(SCOPE_TOOLS.filter(tool => !CASES.some(entry => entry.tool === tool))).toEqual([])
  })

  test('presents every success branch as a value its schema accepts, with nothing internal left', async () => {
    for (const entry of CASES) {
      const { schema, present } = presentationOf(entry.tool)
      const presented = present(await structuredOf(entry), entry.args) as Record<string, unknown>
      const parsed = schema.safeParse(presented)
      expect([entry.tool, entry.args, parsed.success ? 'ok' : parsed.error.message]).toEqual([entry.tool, entry.args, 'ok'])
      // Parsing strips nothing: the presenter emits exactly the declared shape, at every depth.
      expect([entry.tool, parsed.data]).toEqual([entry.tool, presented])
      const json = JSON.stringify(presented)
      expect([entry.tool, FORBIDDEN.exec(json)?.[0] ?? null]).toEqual([entry.tool, null])
      entry.check?.(presented, json)
    }
  })

  test('is total: an empty, foreign or malformed result still answers a value the schema accepts', () => {
    const malformed: unknown[] = [
      {}, null, undefined, [], 'text',
      {
        projectId: 7, settings: 'x', configuration: { backend: 'x', frontend: [1, null] }, tokens: [null, { id: 3 }],
        files: [1, 'a'], slot: [], workload: 'x', domain: { records: 1, status: 4 }, users: { items: [null, 2] },
        commits: [null], connection: 5, git: [], group: 9, members: { items: 'x' }, total: Number.NaN, page: Infinity,
      },
    ]
    for (const [tool, entry] of Object.entries(platformPresentation)) {
      const schema = z.object(entry.output!).strict()
      for (const value of malformed) {
        const presented = entry.present!(value as object, value as Record<string, unknown>)
        const parsed = schema.safeParse(presented)
        expect([tool, value, parsed.success ? 'ok' : parsed.error.message]).toEqual([tool, value, 'ok'])
      }
    }
  })
})

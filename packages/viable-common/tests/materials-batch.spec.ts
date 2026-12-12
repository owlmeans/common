import { describe, expect, test } from 'bun:test'
import Ajv from 'ajv'
import { DEFAULT_UPLOAD_POLICY, FileKind } from '@owlmeans/upload'
import * as barrel from '../src/index.js'
import {
  MATERIAL_PLATFORM_KEYS, MATERIALS_BATCH_EDITABLE_STATUSES, MATERIALS_BATCH_LIMITS, MATERIALS_BATCH_LINK_LIMITS,
  MATERIALS_BATCH_OWNER_MAX, MATERIALS_BATCH_POLICIES, MATERIALS_BATCH_PREFIX, MATERIALS_BATCH_PREFIXES, MATERIALS_CARDS_DIR,
  MATERIALS_CARDS_MAP, MATERIALS_CARDS_MAP_VERSION, MATERIALS_DIR, MATERIALS_LIMITS, MATERIALS_LINK_LIMITS,
  MATERIALS_UPLOAD_POLICY, MaterialIndexEntrySchema, MaterialLinkIntent, MaterialRemoval, MaterialStatus,
  MaterialsBatchKind, MaterialsBatchRecordSchema, MaterialsBatchRefSchema, MaterialsBatchState, MaterialsBatchSummarySchema,
  MaterialsBatchViewSchema, MaterialsCardsMapSchema, ProjectMaterialRecordSchema, REFERENCE_ASKED_ORIGINS,
  ReferenceLinkSchema, ReferenceLinkStatus, ReferenceOrigin, ReferenceResearchSchema, ReferenceResearchStatus,
  materialIndexHelper, materialPathHelper, materialsBatchHelper, referencesLedgerHelper,
} from '../src/materials/index.js'
import type {
  MaterialsBatchRecord, MaterialsBatchSummary, MaterialsBatchView, MaterialsCardsMap, ProjectMaterialRecord,
} from '../src/materials/index.js'
import { ViableWorkcardStatus } from '../src/planning/consts.js'
import { SLOT_BINARY_MAX_BYTES } from '../src/slot/consts.js'

const MiB = 1024 * 1024
const ajv = new Ajv({ allErrors: true, strict: false })

const batch = (patch: Partial<MaterialsBatchRecord> = {}): MaterialsBatchRecord => ({
  id: 'batch-1',
  projectId: 'project-1',
  entityId: 'entity-1',
  slotId: 'slot-1',
  kind: MaterialsBatchKind.Card,
  ownerId: '6650f0c2a1b2c3d4e5f60718',
  scope: 'acme/slot-1/card-6650f0c2a1b2c3d4e5f60718',
  researchScope: 'acme/slot-1/card-6650f0c2a1b2c3d4e5f60718-research',
  state: MaterialsBatchState.Ready,
  readReferences: true,
  files: 2,
  bytes: 4096,
  rejected: 1,
  links: { links: 1, files: 3, bytes: 9000, rejected: 0 },
  generation: 4,
  analysedGeneration: 4,
  analysedAt: new Date('2026-11-29T10:00:00.000Z'),
  analysedDigest: 'a'.repeat(64),
  placedAt: new Date('2026-11-29T10:01:00.000Z'),
  createdAt: new Date('2026-11-29T09:00:00.000Z'),
  updatedAt: new Date('2026-11-29T10:01:00.000Z'),
  ...patch,
})

const row = (patch: Partial<ProjectMaterialRecord> = {}): ProjectMaterialRecord => ({
  projectId: 'project-1',
  entityId: 'entity-1',
  slotId: 'slot-1',
  scope: 'acme/slot-1/card-6650f0c2a1b2c3d4e5f60718',
  path: 'cards/6650f0c2a1b2c3d4e5f60718/screens/login.png',
  name: 'login.png',
  size: 2048,
  status: MaterialStatus.Received,
  batch: { kind: MaterialsBatchKind.Card, id: 'batch-1' },
  createdAt: new Date('2026-11-29T09:30:00.000Z'),
  ...patch,
})

describe('viable-common — material batches: vocabulary and limits', () => {
  test('kinds and states keep their wire values', () => {
    expect(Object.values(MaterialsBatchKind)).toEqual(['card', 'request', 'steer'])
    expect(Object.values(MaterialsBatchState)).toEqual(['open', 'sealed', 'analysing', 'ready', 'disposed', 'failed'])
  })

  test('a card takes a new project\'s limits; a request 10 files, a steering message 5 — one file ceiling for all', () => {
    expect(MATERIALS_BATCH_LIMITS[MaterialsBatchKind.Card]).toBe(MATERIALS_LIMITS)
    expect(MATERIALS_BATCH_LIMITS[MaterialsBatchKind.Request]).toEqual({ files: 10, fileBytes: 12 * MiB, totalBytes: 50 * MiB })
    expect(MATERIALS_BATCH_LIMITS[MaterialsBatchKind.Steer]).toEqual({ files: 5, fileBytes: 12 * MiB, totalBytes: 25 * MiB })
    for (const kind of Object.values(MaterialsBatchKind)) {
      expect([kind, MATERIALS_BATCH_LIMITS[kind].fileBytes]).toEqual([kind, SLOT_BINARY_MAX_BYTES])
      expect([kind, Object.isFrozen(MATERIALS_BATCH_LIMITS[kind])]).toEqual([kind, true])
    }
    expect(Object.isFrozen(MATERIALS_BATCH_LIMITS)).toBe(true)
  })

  test('a card reads a new project\'s references budget, a request a smaller one, a steering message none', () => {
    expect(MATERIALS_BATCH_LINK_LIMITS[MaterialsBatchKind.Card]).toBe(MATERIALS_LINK_LIMITS)
    expect(MATERIALS_BATCH_LINK_LIMITS[MaterialsBatchKind.Request]).toEqual({
      links: 5, files: 50, fileBytes: 12 * MiB, totalBytes: 50 * MiB, research: 2, researchResults: 5, skills: 3,
    })
    expect(Object.values(MATERIALS_BATCH_LINK_LIMITS[MaterialsBatchKind.Steer]).every(limit => limit === 0)).toBe(true)
    expect(Object.keys(MATERIALS_BATCH_LINK_LIMITS[MaterialsBatchKind.Steer]).sort())
      .toEqual(Object.keys(MATERIALS_LINK_LIMITS).sort())
  })

  test('each kind\'s upload policy is the new project\'s narrowed to its limits — archives unpacked, programs refused', () => {
    expect(MATERIALS_BATCH_POLICIES[MaterialsBatchKind.Card]).toBe(MATERIALS_UPLOAD_POLICY)
    for (const kind of [MaterialsBatchKind.Request, MaterialsBatchKind.Steer]) {
      const limits = MATERIALS_BATCH_LIMITS[kind]
      expect(MATERIALS_BATCH_POLICIES[kind]).toEqual({
        ...DEFAULT_UPLOAD_POLICY, maxFiles: limits.files, maxFileBytes: limits.fileBytes, maxTotalBytes: limits.totalBytes,
        unpackArchives: true, refuse: [FileKind.Executable],
      })
      expect(Object.isFrozen(MATERIALS_BATCH_POLICIES[kind])).toBe(true)
      // A copy: narrowing a kind never shares a mutable list with the new project's policy.
      expect(MATERIALS_BATCH_POLICIES[kind].refuse).not.toBe(MATERIALS_UPLOAD_POLICY.refuse)
    }
  })

  test('prefixes, the cards folder and map, the editable statuses', () => {
    expect(MATERIALS_BATCH_PREFIX).toEqual({ card: 'cards', request: 'requests', steer: 'steers' })
    expect(MATERIALS_BATCH_PREFIXES).toEqual(['cards', 'requests', 'steers'])
    expect([MATERIALS_CARDS_DIR, MATERIALS_CARDS_MAP]).toEqual(['docs/materials/cards', 'docs/materials/cards.json'])
    expect(MATERIALS_CARDS_MAP_VERSION).toBe(1)
    expect(MATERIALS_BATCH_EDITABLE_STATUSES).toEqual([ViableWorkcardStatus.Planned, ViableWorkcardStatus.Failed])
    expect(MATERIALS_BATCH_OWNER_MAX).toBe(64)
  })

  test('the new removal reasons, the mention intent and the card and request origins', () => {
    expect([MaterialRemoval.Used, MaterialRemoval.Moderation]).toEqual(['used', 'moderation'])
    expect(MaterialLinkIntent.Mention).toBe('mention')
    expect([ReferenceOrigin.Card, ReferenceOrigin.Request]).toEqual(['card', 'request'])
    expect(REFERENCE_ASKED_ORIGINS).toEqual([
      ReferenceOrigin.Prompt, ReferenceOrigin.Specification, ReferenceOrigin.Ideas, ReferenceOrigin.Card, ReferenceOrigin.Request,
    ])
    // Only a package may come from a fetched link — still.
    expect(REFERENCE_ASKED_ORIGINS).not.toContain(ReferenceOrigin.Link)
  })

  test('the barrel carries the batch module', () => {
    expect(barrel.materialsBatchHelper).toBe(materialsBatchHelper)
    expect(barrel.MATERIALS_BATCH_LIMITS).toBe(MATERIALS_BATCH_LIMITS)
    expect(barrel.MaterialsBatchViewSchema).toBe(MaterialsBatchViewSchema)
    expect(barrel.MaterialsBatchKind).toBe(MaterialsBatchKind)
  })
})

describe('viable-common — material batches: the helper', () => {
  const owner = '6650f0c2a1b2c3d4e5f60718'

  test('limits, link limits and policy by kind', () => {
    for (const kind of Object.values(MaterialsBatchKind)) {
      expect(materialsBatchHelper.limitsOf(kind)).toBe(MATERIALS_BATCH_LIMITS[kind])
      expect(materialsBatchHelper.linkLimitsOf(kind)).toBe(MATERIALS_BATCH_LINK_LIMITS[kind])
      expect(materialsBatchHelper.policyOf(kind)).toBe(MATERIALS_BATCH_POLICIES[kind])
    }
    expect(() => materialsBatchHelper.limitsOf('project' as MaterialsBatchKind)).toThrow(SyntaxError)
  })

  test('storage purposes and catalogue prefixes per kind', () => {
    expect(materialsBatchHelper.purposeOf(MaterialsBatchKind.Card, owner)).toBe(`card-${owner}`)
    expect(materialsBatchHelper.purposeOf(MaterialsBatchKind.Request, 'r1')).toBe('request-r1')
    expect(materialsBatchHelper.purposeOf(MaterialsBatchKind.Steer, 's1')).toBe('steer-s1')
    expect(materialsBatchHelper.researchPurposeOf(MaterialsBatchKind.Card, owner)).toBe(`card-${owner}-research`)
    expect(materialsBatchHelper.prefixOf(MaterialsBatchKind.Card, owner)).toBe(`cards/${owner}`)
    expect(materialsBatchHelper.prefixOf(MaterialsBatchKind.Request, 'r1')).toBe('requests/r1')
    expect(materialsBatchHelper.prefixOf(MaterialsBatchKind.Steer, 's1')).toBe('steers/s1')
    // A purpose fits one storage segment.
    expect(materialsBatchHelper.researchPurposeOf(MaterialsBatchKind.Request, 'x'.repeat(MATERIALS_BATCH_OWNER_MAX)).length)
      .toBeLessThanOrEqual(128)
  })

  test('an owner id that is not one safe segment is refused, never folded into a path', () => {
    for (const bad of ['', '../x', 'a/b', '-lead', 'a b', 'x'.repeat(MATERIALS_BATCH_OWNER_MAX + 1)]) {
      expect(() => materialsBatchHelper.purposeOf(MaterialsBatchKind.Card, bad)).toThrow(SyntaxError)
      expect(() => materialsBatchHelper.prefixOf(MaterialsBatchKind.Card, bad)).toThrow(SyntaxError)
    }
  })

  test('a row\'s path relative to its batch; any other path as it is', () => {
    expect(materialsBatchHelper.relativeOf(`cards/${owner}/screens/login.png`)).toBe('screens/login.png')
    expect(materialsBatchHelper.relativeOf('requests/r1/notes.md')).toBe('notes.md')
    expect(materialsBatchHelper.relativeOf('steers/s1/a/b/c.txt')).toBe('a/b/c.txt')
    for (const path of ['brand/logo.svg', 'cards/only-owner', 'cards//x.png', 'cardsy/a/b.png', 'links/01-x/a.html', 'cards/x/']) {
      expect([path, materialsBatchHelper.relativeOf(path)]).toEqual([path, path])
    }
    const prefix = materialsBatchHelper.prefixOf(MaterialsBatchKind.Steer, 's9')
    expect(materialsBatchHelper.relativeOf(`${prefix}/shot.png`)).toBe('shot.png')
  })

  test('a card\'s documents folder by its code', () => {
    expect(materialsBatchHelper.cardDirOf('US-ABCDE')).toBe('docs/materials/cards/US-ABCDE')
    expect(materialsBatchHelper.cardDirOf('SPEC-12345')).toBe(`${MATERIALS_DIR}/cards/SPEC-12345`)
    for (const bad of ['', '../US-1', 'US/1', '.hidden']) {
      expect(() => materialsBatchHelper.cardDirOf(bad)).toThrow(SyntaxError)
    }
  })

  test('only a planned or a failed card may change its batch', () => {
    expect(materialsBatchHelper.editableStatus(ViableWorkcardStatus.Planned)).toBe(true)
    expect(materialsBatchHelper.editableStatus(ViableWorkcardStatus.Failed)).toBe(true)
    expect(materialsBatchHelper.editableStatus(ViableWorkcardStatus.InProgress)).toBe(false)
    expect(materialsBatchHelper.editableStatus(ViableWorkcardStatus.Completed)).toBe(false)
    expect(materialsBatchHelper.editableStatus('in-design')).toBe(false)
  })
})

describe('viable-common — material batches: reserved for a new project\'s upload', () => {
  test('every batch prefix is reserved, case-insensitive, alone and below', () => {
    for (const path of ['cards', 'cards/x/a.png', 'Cards/x.png', 'REQUESTS/r1/a.md', './steers/s/a.txt', 'steers']) {
      expect([path, materialPathHelper.isReservedPath(path)]).toEqual([path, true])
    }
    for (const path of ['cardsy/a.png', 'brand/cards/a.png', 'request.md', 'steer/a.png', 'my-cards/a.png']) {
      expect([path, materialPathHelper.isReservedPath(path)]).toEqual([path, false])
    }
    // The fetched-file prefix and the generated documents stay reserved; a batch path is not a link path.
    expect(materialPathHelper.isReservedPath('links/01-x/a.html')).toBe(true)
    expect(materialPathHelper.isReservedPath(`${MATERIALS_DIR}/index.md`)).toBe(true)
    expect(materialPathHelper.isLinkPath('cards/x/a.png')).toBe(false)
  })
})

describe('viable-common — material batches: schemas', () => {
  const validateRecord = ajv.compile(MaterialsBatchRecordSchema)
  const validateView = ajv.compile(MaterialsBatchViewSchema)
  const validateSummary = ajv.compile(MaterialsBatchSummarySchema)
  const validateMap = ajv.compile(MaterialsCardsMapSchema)
  const validateRow = ajv.compile(ProjectMaterialRecordSchema)
  const validateEntry = ajv.compile(MaterialIndexEntrySchema)

  test('a batch record: full, minimal, `null` optionals; strays, unknown kinds and states refused', () => {
    expect(validateRecord(batch())).toBe(true)
    expect(validateRecord(batch({
      id: undefined, analysedGeneration: undefined, analysedAt: undefined, analysedDigest: undefined, placedAt: undefined,
      updatedAt: undefined, state: MaterialsBatchState.Open, generation: 0,
    }))).toBe(true)
    expect(validateRecord(batch({ analysedAt: null, lastError: null, disposedAt: null } as any))).toBe(true)
    expect(validateRecord({ ...batch(), extra: 1 })).toBe(false)
    expect(validateRecord(batch({ kind: 'project' as MaterialsBatchKind }))).toBe(false)
    expect(validateRecord(batch({ state: 'lost' as MaterialsBatchState }))).toBe(false)
    expect(validateRecord(batch({ links: { links: 1, files: 1, bytes: 1 } as any }))).toBe(false)
    const { researchScope: _, ...withoutResearch } = batch()
    expect(validateRecord(withoutResearch)).toBe(false)
  })

  test('record schemas are re-applied as a collection validator: no `integer`', () => {
    expect(JSON.stringify(MaterialsBatchRecordSchema)).not.toContain('"integer"')
    expect(JSON.stringify(MaterialsBatchRefSchema)).not.toContain('"integer"')
    expect(JSON.stringify(ProjectMaterialRecordSchema)).not.toContain('"integer"')
  })

  test('a catalogue row names its batch, or none; the index entry never carries it', () => {
    expect(validateRow(row())).toBe(true)
    expect(validateRow(row({ batch: undefined }))).toBe(true)
    expect(validateRow(row({ batch: null } as any))).toBe(true)
    expect(validateRow(row({ batch: { kind: 'project', id: 'b' } as any }))).toBe(false)
    expect(validateRow(row({ batch: { kind: MaterialsBatchKind.Steer } as any }))).toBe(false)
    expect(validateRow(row({ batch: { kind: MaterialsBatchKind.Steer, id: 'b', extra: 1 } as any }))).toBe(false)
    expect(MATERIAL_PLATFORM_KEYS).toContain('batch')
    const entry = materialIndexHelper.entryOf(row())
    expect(entry).not.toHaveProperty('batch')
    expect(validateEntry(entry)).toBe(true)
    expect(validateEntry({ ...entry, batch: { kind: MaterialsBatchKind.Card, id: 'b' } })).toBe(false)
    expect(Object.keys((MaterialIndexEntrySchema as any).properties)).not.toContain('batch')
  })

  test('a row disposed after its run, or refused by the content gate', () => {
    expect(validateRow(row({ status: MaterialStatus.Removed, reason: MaterialRemoval.Used }))).toBe(true)
    expect(validateRow(row({ status: MaterialStatus.Removed, reason: MaterialRemoval.Moderation }))).toBe(true)
    expect(validateEntry(materialIndexHelper.entryOf(row({ status: MaterialStatus.Removed, reason: MaterialRemoval.Used }))))
      .toBe(true)
  })

  test('the ledger takes a card\'s and a request\'s links and research, and a mention', () => {
    const validateLink = ajv.compile(ReferenceLinkSchema)
    const validateResearch = ajv.compile(ReferenceResearchSchema)
    const link = {
      id: referencesLedgerHelper.linkIdOf('https://api.example.com/v1'), url: 'https://api.example.com/v1',
      normalized: 'https://api.example.com/v1', intents: [MaterialLinkIntent.Mention], own: false,
      origin: ReferenceOrigin.Card, status: ReferenceLinkStatus.Skipped, reason: 'product data',
    }
    expect(validateLink(link)).toBe(true)
    expect(validateLink({ ...link, origin: ReferenceOrigin.Request })).toBe(true)
    expect(validateLink({ ...link, origin: ReferenceOrigin.Link })).toBe(false)
    expect(validateResearch({ id: 'r1', query: 'q', origin: ReferenceOrigin.Request, status: ReferenceResearchStatus.Pending }))
      .toBe(true)
    const ledger = referencesLedgerHelper.parse(JSON.stringify({ links: [link], research: [], packages: [] }))
    expect(ledger.links.map(one => [one.origin, one.intents])).toEqual([[ReferenceOrigin.Card, [MaterialLinkIntent.Mention]]])
  })

  test('a batch view: closed, entries as index entries, the ledger and generated documents optional', () => {
    const view: MaterialsBatchView = {
      id: 'batch-1', kind: MaterialsBatchKind.Card, ownerId: '6650f0c2a1b2c3d4e5f60718', state: MaterialsBatchState.Ready,
      readReferences: true, files: 1, bytes: 2048, rejected: 0, links: { links: 0, files: 0, bytes: 0, rejected: 0 },
      analysedAt: '2026-11-29T10:00:00.000Z',
      entries: [{ ...materialIndexHelper.entryOf(row()), path: 'screens/login.png' }],
      ledger: referencesLedgerHelper.empty(),
      generated: [],
    }
    expect(validateView(view)).toBe(true)
    expect(validateView({ ...view, links: null, ledger: null, generated: null, analysedAt: null, disposedAt: null, lastError: null }))
      .toBe(true)
    const { ledger: _l, generated: _g, links: _k, analysedAt: _a, ...minimal } = view
    expect(validateView({ ...minimal, entries: [] })).toBe(true)
    expect(validateView({ ...view, scope: 'acme/s/card-x' })).toBe(false)
    expect(validateView({ ...view, entityId: 'e' })).toBe(false)
    expect(validateView({ ...view, entries: [{ ...view.entries[0], projectId: 'p' }] })).toBe(false)
    expect(validateView({ ...view, analysedAt: new Date() })).toBe(false)
  })

  test('a board summary and the cards map', () => {
    const summary: MaterialsBatchSummary = {
      ownerId: 'c1', kind: MaterialsBatchKind.Card, state: MaterialsBatchState.Open, files: 2, links: 1,
    }
    expect(validateSummary(summary)).toBe(true)
    expect(validateSummary({ ...summary, bytes: 1 })).toBe(false)
    expect(validateSummary({ ...summary, links: undefined })).toBe(false)

    const map: MaterialsCardsMap = {
      version: MATERIALS_CARDS_MAP_VERSION,
      cards: [{ id: 'c1', code: 'US-ABCDE', dir: materialsBatchHelper.cardDirOf('US-ABCDE') }],
    }
    expect(validateMap(map)).toBe(true)
    expect(validateMap({ ...map, cards: [{ id: 'c1', code: 'US-ABCDE' }] })).toBe(false)
    expect(validateMap({ ...map, extra: true })).toBe(false)
    expect(validateMap({ cards: [] })).toBe(false)
  })
})

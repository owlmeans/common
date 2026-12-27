import { describe, expect, test } from 'bun:test'
import Ajv from 'ajv'
import { makeSchemaRegistry, WorkcardKind, type Workcard } from '@owlmeans/planning'
import { ProjectArea } from '../src/areas/consts.js'
import {
  VIABLE_FEATURE_TYPE, VIABLE_FLOW_SCHEMAS, VIABLE_IMPROVEMENT_TYPE, VIABLE_SPEC_CARD_TYPE, VIABLE_TASK_TYPE,
  VIABLE_TYPE_SCHEMAS, VIABLE_USER_STORY_TYPE, VIABLE_WORK_TYPES, ViableFeatureFieldsSchema, ViableImprovementFieldsSchema,
  ViableSpecCardFieldsSchema, ViableTaskFieldsSchema, ViableWorkcardFieldsSchema, ViableWorkcardStatus, viableWorkHelper,
  WORKCARD_BOUND_TWICE_LABEL, WORKCARD_UNDELIVERED_LABEL_MAX, WORKCARD_UNDELIVERED_LABELS, WORKCARD_UNDELIVERED_MAX,
  WorkcardUndeliveredLabel, WorkRerunScope, workRerunHelper,
} from '../src/planning/index.js'

const card = (id: string, type: string, status: ViableWorkcardStatus): Workcard =>
  ({ id, kind: WorkcardKind.Card, type, status, title: id, parent: 'p', parents: ['p', 'c'] }) as Workcard

const spec = card('c', VIABLE_SPEC_CARD_TYPE, ViableWorkcardStatus.Failed)
const feature = card('c', VIABLE_FEATURE_TYPE, ViableWorkcardStatus.Failed)

describe('viable-common — a container\'s re-run', () => {
  const members = [
    card('done', VIABLE_USER_STORY_TYPE, ViableWorkcardStatus.Completed),
    card('broken', VIABLE_USER_STORY_TYPE, ViableWorkcardStatus.Failed),
    card('fresh', VIABLE_USER_STORY_TYPE, ViableWorkcardStatus.Planned),
    card('imp', VIABLE_IMPROVEMENT_TYPE, ViableWorkcardStatus.Failed),
    card('task', VIABLE_TASK_TYPE, ViableWorkcardStatus.Planned),
  ]

  test('failed takes only the failed members; unfinished every one not completed — in the order given', () => {
    expect(workRerunHelper.membersOf(spec, members, WorkRerunScope.Failed).map(one => one.id)).toEqual(['broken', 'imp'])
    expect(workRerunHelper.membersOf(spec, members, WorkRerunScope.Unfinished).map(one => one.id)).toEqual(['broken', 'fresh', 'imp', 'task'])
  })

  test('a feature re-runs only its user stories — the units its planned run builds', () => {
    expect(workRerunHelper.membersOf(feature, members, WorkRerunScope.Failed).map(one => one.id)).toEqual(['broken'])
    expect(workRerunHelper.membersOf(feature, members, WorkRerunScope.Unfinished).map(one => one.id)).toEqual(['broken', 'fresh'])
  })

  test('a member in progress is never taken, and blocks every re-run', () => {
    const running = [...members, card('alone', VIABLE_USER_STORY_TYPE, ViableWorkcardStatus.InProgress)]
    expect(workRerunHelper.membersOf(spec, running, WorkRerunScope.Unfinished).map(one => one.id)).not.toContain('alone')
    expect(workRerunHelper.blockOf(spec, running)).toBe('member')
    expect(workRerunHelper.scopesOf(spec, running)).toEqual([])
  })

  test('a running container offers nothing; otherwise each scope that has members, failed first', () => {
    expect(workRerunHelper.blockOf({ status: ViableWorkcardStatus.InProgress }, members)).toBe('running')
    expect(workRerunHelper.scopesOf({ ...spec, status: ViableWorkcardStatus.InProgress }, members)).toEqual([])
    expect(workRerunHelper.blockOf(spec, members)).toBeNull()
    expect(workRerunHelper.scopesOf(spec, members)).toEqual([WorkRerunScope.Failed, WorkRerunScope.Unfinished])
    const planned = members.filter(one => one.status !== ViableWorkcardStatus.Failed)
    expect(workRerunHelper.scopesOf(spec, planned)).toEqual([WorkRerunScope.Unfinished])
    const done = members.filter(one => one.status === ViableWorkcardStatus.Completed)
    expect(workRerunHelper.scopesOf(spec, done)).toEqual([])
    expect(workRerunHelper.scopesOf(spec, [])).toEqual([])
  })

  test('the design stage: design-failed counts as failed, designed as unfinished, in-design as running', () => {
    const staged = [
      card('done', VIABLE_USER_STORY_TYPE, ViableWorkcardStatus.Completed),
      card('undesigned', VIABLE_USER_STORY_TYPE, ViableWorkcardStatus.DesignFailed),
      card('ready', VIABLE_USER_STORY_TYPE, ViableWorkcardStatus.Designed),
      card('broken', VIABLE_USER_STORY_TYPE, ViableWorkcardStatus.Failed),
      card('fresh', VIABLE_USER_STORY_TYPE, ViableWorkcardStatus.Planned),
    ]
    expect(workRerunHelper.membersOf(spec, staged, WorkRerunScope.Failed).map(one => one.id)).toEqual(['undesigned', 'broken'])
    expect(workRerunHelper.membersOf(spec, staged, WorkRerunScope.Unfinished).map(one => one.id))
      .toEqual(['undesigned', 'ready', 'broken', 'fresh'])
    expect(workRerunHelper.blockOf(spec, staged)).toBeNull()
    expect(workRerunHelper.scopesOf(spec, staged)).toEqual([WorkRerunScope.Failed, WorkRerunScope.Unfinished])

    const designing = [...staged, card('designing', VIABLE_USER_STORY_TYPE, ViableWorkcardStatus.InDesign)]
    expect(workRerunHelper.membersOf(spec, designing, WorkRerunScope.Unfinished).map(one => one.id)).not.toContain('designing')
    expect(workRerunHelper.blockOf(spec, designing)).toBe('member')
    expect(workRerunHelper.scopesOf(spec, designing)).toEqual([])
    expect(workRerunHelper.blockOf({ status: ViableWorkcardStatus.InDesign }, staged)).toBe('running')
    // Only designed members left: nothing failed, all of them unfinished.
    const designed = staged.filter(one => one.status === ViableWorkcardStatus.Designed)
    expect(workRerunHelper.scopesOf(spec, designed)).toEqual([WorkRerunScope.Unfinished])
  })

  test('the test stage: a developed member is never rebuilt, so a re-run offer never repeats on it', () => {
    const tested = [
      card('done', VIABLE_USER_STORY_TYPE, ViableWorkcardStatus.Completed),
      card('built', VIABLE_USER_STORY_TYPE, ViableWorkcardStatus.Developed),
      card('open', VIABLE_USER_STORY_TYPE, ViableWorkcardStatus.Gaps),
    ]
    expect(workRerunHelper.membersOf(feature, tested, WorkRerunScope.Unfinished).map(one => one.id)).toEqual(['open'])
    expect(workRerunHelper.membersOf(feature, tested, WorkRerunScope.Failed).map(one => one.id)).toEqual(['open'])
    // Only a developed member beside completed ones: nothing to re-run — its own tests continue it.
    const developed = tested.filter(one => one.status !== ViableWorkcardStatus.Gaps)
    expect(workRerunHelper.scopesOf(feature, developed)).toEqual([])
    // A member in testing runs: never taken, and it blocks every re-run.
    const testing = [...developed, card('testing', VIABLE_USER_STORY_TYPE, ViableWorkcardStatus.InTesting)]
    expect(workRerunHelper.blockOf(feature, testing)).toBe('member')
    expect(workRerunHelper.scopesOf(feature, testing)).toEqual([])
    // So does a member a Fix gaps run holds — and a container one holds.
    const fixing = [...tested, card('fixing', VIABLE_USER_STORY_TYPE, ViableWorkcardStatus.FixingGaps)]
    expect(workRerunHelper.membersOf(feature, fixing, WorkRerunScope.Unfinished).map(one => one.id)).toEqual(['open'])
    expect(workRerunHelper.blockOf(feature, fixing)).toBe('member')
    expect(workRerunHelper.blockOf({ status: ViableWorkcardStatus.FixingGaps }, tested)).toBe('running')
  })

  test('the scope words are the wire values', () => {
    expect(Object.values(WorkRerunScope)).toEqual(['failed', 'unfinished'])
    expect(workRerunHelper.isScope('failed')).toBe(true)
    expect(workRerunHelper.isScope('unfinished')).toBe(true)
    expect(workRerunHelper.isScope('all')).toBe(false)
    expect(workRerunHelper.isScope(undefined)).toBe(false)
  })
})

/** The warning US-53N51 (RockRM) completed with — its own endpoint answered by nothing. */
const ROCKRM_WARNING = 'resource modules or columns wrong: 1 — sources/backend/src/resources/context-signal/context-signal.ts; '
  + 'endpoints not bound exactly once: 1 — appProtocols.api.crmAnswer.ask'

const BOUND_TWICE_SENTENCE = 'ENDPOINT BOUND TWICE — `appProtocols.api.crmAnswer.ask` is bound 2 times in `sources/api/src/entrypoints.ts`'
  + ' (`ask`, `askAgain`): one route answers with whichever registered last, or the server refuses to start.'

const withFields = (id: string, type: string, status: ViableWorkcardStatus, fields: Record<string, unknown>): Workcard =>
  ({ ...card(id, type, status), fields }) as Workcard

describe('viable-common — a completed member left undelivered', () => {
  test('the undelivered labels are the engine\'s spellings, and bound twice is not one of them', () => {
    expect([...WORKCARD_UNDELIVERED_LABELS]).toEqual([
      'ENDPOINT NEVER BOUND', 'endpoints not bound exactly once', 'MODEL NEVER REACHED', 'CAPABILITY NOT AVAILABLE',
      'REQUESTED PACKAGE NOT INSTALLED', 'CAPABILITY NOT USED',
    ] as WorkcardUndeliveredLabel[])
    expect(WORKCARD_UNDELIVERED_LABELS).toEqual(Object.values(WorkcardUndeliveredLabel))
    expect(WORKCARD_UNDELIVERED_LABELS).not.toContain(WORKCARD_BOUND_TWICE_LABEL as WorkcardUndeliveredLabel)
    expect(Object.isFrozen(WORKCARD_UNDELIVERED_LABELS)).toBe(true)
  })

  test('RockRM\'s US-53N51 — completed with its endpoint unbound — is undelivered from its warning alone', () => {
    const member = { fields: { warning: ROCKRM_WARNING } }
    expect(workRerunHelper.undeliveredOf(member)).toEqual([WorkcardUndeliveredLabel.EndpointsNotBoundOnce])
    expect(workRerunHelper.isUndelivered(member)).toBe(true)
  })

  test('a re-run of failed takes the undelivered completed member beside the failed ones; unfinished takes it too', () => {
    const members = [
      card('done', VIABLE_USER_STORY_TYPE, ViableWorkcardStatus.Completed),
      withFields('hollow', VIABLE_USER_STORY_TYPE, ViableWorkcardStatus.Completed, { area: 'user', primary: false, warning: ROCKRM_WARNING }),
      card('broken', VIABLE_USER_STORY_TYPE, ViableWorkcardStatus.Failed),
      card('fresh', VIABLE_USER_STORY_TYPE, ViableWorkcardStatus.Planned),
    ]
    expect(workRerunHelper.membersOf(spec, members, WorkRerunScope.Failed).map(one => one.id)).toEqual(['hollow', 'broken'])
    expect(workRerunHelper.membersOf(spec, members, WorkRerunScope.Unfinished).map(one => one.id)).toEqual(['hollow', 'broken', 'fresh'])
  })

  test('a container whose members all completed offers Re-run failed when one left a feature undelivered — SPEC-EKAWY', () => {
    const fifteen = Array.from({ length: 14 }, (_, at) => card(`ok-${at}`, VIABLE_USER_STORY_TYPE, ViableWorkcardStatus.Completed))
    const members = [...fifteen, withFields('US-53N51', VIABLE_USER_STORY_TYPE, ViableWorkcardStatus.Completed, { warning: ROCKRM_WARNING })]
    expect(workRerunHelper.scopesOf(spec, members)).toEqual([WorkRerunScope.Failed, WorkRerunScope.Unfinished])
    expect(workRerunHelper.membersOf(spec, members, WorkRerunScope.Failed).map(one => one.id)).toEqual(['US-53N51'])
    expect(workRerunHelper.scopesOf(spec, fifteen)).toEqual([])
  })

  test('a member whose only endpoint issue is BOUND TWICE is delivered', () => {
    expect(workRerunHelper.isUndelivered({ fields: { warning: BOUND_TWICE_SENTENCE } })).toBe(false)
    // The summary class, every endpoint it names shown bound twice in the same warning.
    const proven = `${BOUND_TWICE_SENTENCE}; endpoints not bound exactly once: 1 — appProtocols.api.crmAnswer.ask`
    expect(workRerunHelper.undeliveredOf({ fields: { warning: proven } })).toEqual([])
    const members = [withFields('twice', VIABLE_USER_STORY_TYPE, ViableWorkcardStatus.Completed, { warning: proven })]
    expect(workRerunHelper.membersOf(spec, members, WorkRerunScope.Failed)).toEqual([])
    expect(workRerunHelper.scopesOf(spec, members)).toEqual([])
  })

  test('the summary class stays undelivered while one endpoint it names is not shown bound twice', () => {
    const two = `${BOUND_TWICE_SENTENCE}; endpoints not bound exactly once: 2 — appProtocols.api.crmAnswer.ask, appProtocols.api.deal.export`
    expect(workRerunHelper.isUndelivered({ fields: { warning: two } })).toBe(true)
    // Places the summary did not list ("… k more") prove nothing.
    const more = `${BOUND_TWICE_SENTENCE}; endpoints not bound exactly once: 9 — appProtocols.api.crmAnswer.ask, … 8 more`
    expect(workRerunHelper.isUndelivered({ fields: { warning: more } })).toBe(true)
    // An unreadable section proves nothing either.
    expect(workRerunHelper.isUndelivered({ fields: { warning: 'endpoints not bound exactly once' } })).toBe(true)
  })

  test('the structured field decides first — `[]` is delivered whatever the warning says, labels as recorded', () => {
    expect(workRerunHelper.isUndelivered({ fields: { warning: ROCKRM_WARNING, undelivered: [] } })).toBe(false)
    expect(workRerunHelper.undeliveredOf({ fields: { warning: '', undelivered: [WorkcardUndeliveredLabel.ModelNeverReached] } }))
      .toEqual([WorkcardUndeliveredLabel.ModelNeverReached])
    expect(workRerunHelper.undeliveredOf({ fields: { undelivered: ['CAPABILITY NOT AVAILABLE', '', 7, null] } }))
      .toEqual(['CAPABILITY NOT AVAILABLE'])
    // `null` or another shape is a card that predates the field: the warning decides.
    expect(workRerunHelper.isUndelivered({ fields: { warning: ROCKRM_WARNING, undelivered: null } })).toBe(true)
    expect(workRerunHelper.isUndelivered({ fields: { warning: ROCKRM_WARNING, undelivered: 'yes' } })).toBe(true)
    const members = [
      withFields('cleared', VIABLE_USER_STORY_TYPE, ViableWorkcardStatus.Completed, { warning: ROCKRM_WARNING, undelivered: [] }),
      withFields('marked', VIABLE_USER_STORY_TYPE, ViableWorkcardStatus.Completed, { undelivered: [WorkcardUndeliveredLabel.EndpointNeverBound] }),
    ]
    expect(workRerunHelper.membersOf(spec, members, WorkRerunScope.Failed).map(one => one.id)).toEqual(['marked'])
  })

  test('every label is matched case-insensitively, in the list\'s order; other warnings are delivered defects', () => {
    const warning = 'REQUESTED PACKAGE NOT INSTALLED: 1 — xlsx; model never reached: 1 — sources/backend/src/agents/answer.ts; '
      + 'ENDPOINT NEVER BOUND — `appProtocols.api.crmAnswer.ask` is declared…; CAPABILITY NOT AVAILABLE: 1 — mail-sync'
    expect(workRerunHelper.undeliveredOf({ fields: { warning } })).toEqual([
      'ENDPOINT NEVER BOUND', 'MODEL NEVER REACHED', 'CAPABILITY NOT AVAILABLE', 'REQUESTED PACKAGE NOT INSTALLED',
    ])
    expect(workRerunHelper.isUndelivered({ fields: { warning: 'resource modules or columns wrong: 1 — sources/backend/src/x.ts' } })).toBe(false)
    expect(workRerunHelper.isUndelivered({ fields: { warning: '' } })).toBe(false)
    expect(workRerunHelper.isUndelivered({ fields: {} })).toBe(false)
    expect(workRerunHelper.isUndelivered({})).toBe(false)
    expect(workRerunHelper.isUndelivered({ fields: null })).toBe(false)
  })

  test('in progress is never taken, and a feature still takes only its user stories', () => {
    const members = [
      withFields('running', VIABLE_USER_STORY_TYPE, ViableWorkcardStatus.InProgress, { warning: ROCKRM_WARNING }),
      withFields('imp', VIABLE_IMPROVEMENT_TYPE, ViableWorkcardStatus.Completed, { warning: ROCKRM_WARNING }),
      withFields('story', VIABLE_USER_STORY_TYPE, ViableWorkcardStatus.Completed, { warning: ROCKRM_WARNING }),
    ]
    expect(workRerunHelper.membersOf(spec, members, WorkRerunScope.Failed).map(one => one.id)).toEqual(['imp', 'story'])
    expect(workRerunHelper.membersOf(feature, members, WorkRerunScope.Failed).map(one => one.id)).toEqual(['story'])
    expect(workRerunHelper.membersOf(feature, members, WorkRerunScope.Unfinished).map(one => one.id)).toEqual(['story'])
  })

  test('a plain { type, status } member reads as delivered — every reader written before stays exact', () => {
    const plain = [{ type: VIABLE_USER_STORY_TYPE, status: ViableWorkcardStatus.Completed }, { type: VIABLE_TASK_TYPE, status: ViableWorkcardStatus.Failed }]
    expect(workRerunHelper.membersOf(spec, plain, WorkRerunScope.Failed)).toEqual([plain[1]!])
    expect(workRerunHelper.scopesOf(spec, plain)).toEqual([WorkRerunScope.Failed, WorkRerunScope.Unfinished])
  })
})

describe('viable-common — the undelivered field on every work card', () => {
  const ajv = new Ajv({ allErrors: true, strict: false })

  test('each work type declares `undelivered` beside `warning`, bounded, and a retype keeps it', () => {
    const registry = makeSchemaRegistry({ version: 1, types: VIABLE_TYPE_SCHEMAS, flows: VIABLE_FLOW_SCHEMAS })
    for (const type of VIABLE_WORK_TYPES) {
      const base = type === VIABLE_USER_STORY_TYPE ? { area: ProjectArea.Guest, primary: false } : {}
      const validate = registry.validator(type)
      expect(validate({ ...base, warning: ROCKRM_WARNING, undelivered: [WorkcardUndeliveredLabel.EndpointNeverBound] }), type).toBe(true)
      expect(validate({ ...base, undelivered: [] }), type).toBe(true)
      expect(validate({ ...base, undelivered: null }), type).toBe(true)
      expect(validate({ ...base, undelivered: [''] }), type).toBe(false)
      expect(validate({ ...base, undelivered: ['x'.repeat(WORKCARD_UNDELIVERED_LABEL_MAX + 1)] }), type).toBe(false)
      expect(validate({ ...base, undelivered: Array.from({ length: WORKCARD_UNDELIVERED_MAX + 1 }, (_, at) => `L${at}`) }), type).toBe(false)
      expect(validate({ ...base, undelivered: ['A', 'A'] }), type).toBe(false)
      expect(viableWorkHelper.fieldsFor(type, { undelivered: ['MODEL NEVER REACHED'] })).toMatchObject({ undelivered: ['MODEL NEVER REACHED'] })
    }
    for (const schema of [ViableWorkcardFieldsSchema, ViableSpecCardFieldsSchema, ViableFeatureFieldsSchema, ViableImprovementFieldsSchema, ViableTaskFieldsSchema]) {
      expect(ajv.compile(schema)({ ...(schema === ViableWorkcardFieldsSchema ? { area: 'user', primary: true } : {}), undelivered: ['A'] })).toBe(true)
    }
  })
})

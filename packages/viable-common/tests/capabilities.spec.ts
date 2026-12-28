import { describe, expect, test } from 'bun:test'
import Ajv from 'ajv'
import { makeSchemaRegistry, WorkcardKind, type Workcard } from '@owlmeans/planning'
import { ProjectArea } from '../src/areas/consts.js'
import { CapabilityGrantKey } from '../src/stack/index.js'
import type { StackCapabilities, StackRef } from '../src/stack/index.js'
import {
  NO_CAPABILITIES, WORKCARD_ACTION_DEFAULT_METHOD, WORKCARD_CAPABILITY_GRANTED, WORKCARD_CAPABILITY_KINDS,
  WORKCARD_CAPABILITY_SOURCES,
  WorkcardDesignCapabilitiesSchema, WorkcardDesignSchema, workcardActionHelper, workcardCapabilitiesHelper, workcardDesignHelper,
} from '../src/design/index.js'
import type { WorkcardDesign, WorkcardDesignApi, WorkcardDesignCapabilities } from '../src/design/index.js'
import {
  VIABLE_FLOW_SCHEMAS, VIABLE_PROJECT_TYPE, VIABLE_TYPE_SCHEMAS, ViableProjectFieldsSchema, viableCardHelper,
} from '../src/planning/index.js'
import type { ViableProjectFields } from '../src/planning/index.js'

const ajv = new Ajv({ allErrors: true, strict: false })

/** US-53N51's needs and grants as the capability step should record them — a model, and a mail package refused. */
const CAPABILITIES: WorkcardDesignCapabilities = {
  needs: [
    {
      key: 'crm-answer', kind: 'model', side: 'backend',
      quote: 'ask a plain-language question about any account, deal or rep',
      purpose: 'Answer a question over the scoped CRM records, with citations.',
    },
    { key: 'mail-sync', kind: 'library', side: 'worker', quote: 'sync email and calendar', purpose: 'Read the rep\'s mailbox.' },
  ],
  grants: [
    {
      need: 'crm-answer', source: 'stack', capability: CapabilityGrantKey.Model, status: 'installed',
      packages: [{ name: '@owlmeans/llm', range: '^0.2.3', side: 'backend', skill: 'llm' }],
    },
    { need: 'mail-sync', source: 'npm', packages: [], status: 'refused', reason: 'No vetted package fits.' },
  ],
}

/** The action-only group a question endpoint gets: no resource, no persisted type, no CRUDL operation. */
const ASK_GROUP: WorkcardDesignApi = {
  path: 'sources/api/src/app/crm-answer',
  entity: 'CrmAnswer',
  type: 'sources/common/src/types/crm-answer.ts',
  model: '',
  endpoints: [],
  operations: [],
  actions: [{ name: 'ask', purpose: 'Answer a question over the CRM records.', input: 'CrmQuestion', output: 'CrmAnswer', model: 'call' }],
}

const design = (extra: Partial<WorkcardDesign> = {}): WorkcardDesign => workcardDesignHelper.emptyWorkcardDesign({
  code: 'US-53N51', narrative: 'A rep asks a plain-language question.', area: ProjectArea.User, ...extra,
})

describe('viable-common — capability grant keys on the stack', () => {
  test('the grant keys are wire values', () => {
    expect(Object.values(CapabilityGrantKey)).toEqual([
      'model', 'agents', 'queue', 'schedule', 'kv', 'files', 'integration', 'machine-auth', 'public-document', 'payment',
      'planning', 'bot', 'documents', 'media',
    ] as CapabilityGrantKey[])
  })

  test('the model flag is optional and a stack ref without grants is the ref it always was', () => {
    const without: StackCapabilities = { postgres: true, kv: false, queue: false, worker: false, agents: false, validation: true, marketingConsent: true }
    const granted: StackCapabilities = { ...without, model: true }
    expect('model' in without).toBe(false)
    expect(granted.model).toBe(true)
    const ref: StackRef = { id: 'owlmeans-fullstack-ts', case: 'work-management-tenanted' }
    expect(JSON.stringify(ref)).toBe('{"id":"owlmeans-fullstack-ts","case":"work-management-tenanted"}')
    const withGrant: StackRef = { ...ref, grants: [CapabilityGrantKey.Model] }
    expect(JSON.stringify(withGrant)).toBe('{"id":"owlmeans-fullstack-ts","case":"work-management-tenanted","grants":["model"]}')
  })
})

describe('viable-common — a design\'s capabilities', () => {
  test('a design without the block reads as nothing beyond the blueprint — one frozen constant', () => {
    expect(workcardCapabilitiesHelper.capabilitiesOf()).toBe(NO_CAPABILITIES)
    expect(workcardCapabilitiesHelper.capabilitiesOf(null)).toBe(NO_CAPABILITIES)
    expect(workcardCapabilitiesHelper.capabilitiesOf(design())).toBe(NO_CAPABILITIES)
    expect(workcardCapabilitiesHelper.capabilitiesOf({ capabilities: null })).toBe(NO_CAPABILITIES)
    expect(NO_CAPABILITIES).toEqual({ needs: [], grants: [] })
    expect(Object.isFrozen(NO_CAPABILITIES) && Object.isFrozen(NO_CAPABILITIES.needs) && Object.isFrozen(NO_CAPABILITIES.grants)).toBe(true)
    expect(workcardCapabilitiesHelper.grantKeysOf(design())).toEqual([])
    expect(workcardCapabilitiesHelper.refusedNeedsOf(design())).toEqual([])
    expect('capabilities' in design()).toBe(false)
    expect(workcardCapabilitiesHelper.capabilitiesOf(design({ capabilities: CAPABILITIES }))).toBe(CAPABILITIES)
  })

  test('grant keys: the given ones by default, unique, in key order whatever order they were recorded in', () => {
    const grants: WorkcardDesignCapabilities['grants'] = [
      { need: 'n1', source: 'stack', capability: CapabilityGrantKey.Kv, packages: [], status: 'planned' },
      { need: 'n2', source: 'stack', capability: CapabilityGrantKey.Model, packages: [], status: 'installed' },
      { need: 'n3', source: 'stack', capability: CapabilityGrantKey.Model, packages: [], status: 'planned' },
      { need: 'n4', source: 'stack', capability: CapabilityGrantKey.Queue, packages: [], status: 'refused' },
      { need: 'n5', source: 'stack', capability: CapabilityGrantKey.Schedule, packages: [], status: 'researching' },
      { need: 'n6', source: 'owlmeans', packages: [{ name: '@owlmeans/mailer', side: 'backend' }], status: 'installed' },
    ]
    const holder = { capabilities: { needs: [], grants } }
    expect(WORKCARD_CAPABILITY_GRANTED).toEqual(['planned', 'installed'])
    expect(workcardCapabilitiesHelper.grantKeysOf(holder)).toEqual([CapabilityGrantKey.Model, CapabilityGrantKey.Kv])
    expect(workcardCapabilitiesHelper.grantKeysOf(holder, ['installed'])).toEqual([CapabilityGrantKey.Model])
    expect(workcardCapabilitiesHelper.grantKeysOf(holder, ['refused', 'researching'])).toEqual([CapabilityGrantKey.Queue, CapabilityGrantKey.Schedule])
    expect(workcardCapabilitiesHelper.grantKeysOf(design({ capabilities: CAPABILITIES }))).toEqual([CapabilityGrantKey.Model])
  })

  test('a need is refused only when every grant recorded for it is', () => {
    expect(workcardCapabilitiesHelper.refusedNeedsOf(design({ capabilities: CAPABILITIES })).map(need => need.key)).toEqual(['mail-sync'])
    const retried: WorkcardDesignCapabilities = {
      needs: CAPABILITIES.needs,
      grants: [...CAPABILITIES.grants, { need: 'mail-sync', source: 'npm', packages: [], status: 'researching' }],
    }
    expect(workcardCapabilitiesHelper.refusedNeedsOf({ capabilities: retried })).toEqual([])
    expect(workcardCapabilitiesHelper.refusedNeedsOf({ capabilities: { needs: CAPABILITIES.needs, grants: [] } })).toEqual([])
  })

  test('the union of grant lists is one canonical list — values no key names dropped', () => {
    expect(workcardCapabilitiesHelper.unionGrantKeys(['kv', 'model'], null, undefined, ['model', 'agents', 'mail', 7]))
      .toEqual([CapabilityGrantKey.Model, CapabilityGrantKey.Agents, CapabilityGrantKey.Kv])
    expect(workcardCapabilitiesHelper.unionGrantKeys()).toEqual([])
    expect(workcardCapabilitiesHelper.unionGrantKeys('model' as never)).toEqual([])
  })

  test('the design schema accepts the block and an older design without it; refuses an unknown kind, status or key', () => {
    const validate = ajv.compile(WorkcardDesignSchema)
    expect(validate(design())).toBe(true)
    expect(validate(design({ capabilities: CAPABILITIES }))).toBe(true)
    expect(validate({ ...design(), capabilities: null })).toBe(true)
    const block = ajv.compile(WorkcardDesignCapabilitiesSchema)
    expect(block(CAPABILITIES)).toBe(true)
    expect(WORKCARD_CAPABILITY_KINDS).toEqual([
      'model', 'agents', 'queue', 'schedule', 'kv', 'files', 'integration', 'machine-auth', 'public-document', 'payment',
      'planning', 'bot', 'documents', 'media', 'library',
    ])
    expect(block({ ...CAPABILITIES, needs: [{ ...CAPABILITIES.needs[0], kind: 'integration', system: 'Acme Books' }] })).toBe(true)
    expect(block({ ...CAPABILITIES, needs: [{ ...CAPABILITIES.needs[0], kind: 'mail' }] })).toBe(false)
    expect(block({ ...CAPABILITIES, needs: [{ ...CAPABILITIES.needs[0], side: 'frontend' }] })).toBe(false)
    expect(block({ ...CAPABILITIES, grants: [{ ...CAPABILITIES.grants[0], status: 'done' }] })).toBe(false)
    expect(block({ ...CAPABILITIES, grants: [{ ...CAPABILITIES.grants[0], capability: 'mail' }] })).toBe(false)
    expect(block({ ...CAPABILITIES, grants: [{ ...CAPABILITIES.grants[0], capability: null }] })).toBe(true)
    expect(block({ needs: [], grants: [], extra: true })).toBe(false)
    expect(block({ needs: [] })).toBe(false)
  })

  test('a need names the flow steps and criteria that depend on it; a grant may be the application\'s own code', () => {
    const block = ajv.compile(WorkcardDesignCapabilitiesSchema)
    expect([...WORKCARD_CAPABILITY_SOURCES]).toEqual(['stack', 'owlmeans', 'npm', 'own-code'])
    const need = { ...CAPABILITIES.needs[1], hops: ['F1#2'], criteria: ['C3'] }
    const own: WorkcardDesignCapabilities = {
      needs: [need], grants: [{ need: need.key, source: 'own-code', packages: [], status: 'planned' }],
    }
    expect(block(own)).toBe(true)
    expect(block({ ...own, needs: [{ ...need, hops: null, criteria: null }] })).toBe(true)
    expect(block({ ...own, needs: [{ ...need, hops: 'F1#2' }] })).toBe(false)
    expect(block({ ...own, grants: [{ ...own.grants[0], source: 'code' }] })).toBe(false)
    // Written by the card itself: the need is met, and no grantable capability comes with it.
    expect(workcardCapabilitiesHelper.blockedNeedsOf({ capabilities: own })).toEqual([])
    expect(workcardCapabilitiesHelper.refusedNeedsOf({ capabilities: own })).toEqual([])
    expect(workcardCapabilitiesHelper.grantKeysOf({ capabilities: own })).toEqual([])
  })
})

describe('viable-common — action endpoint groups', () => {
  test('a group without actions is read exactly as before; an action-only group has no CRUDL operation', () => {
    const crudl: WorkcardDesignApi = { path: 'sources/api/src/app/deal', entity: 'Deal', type: 'sources/common/src/types/deal.ts', model: '', endpoints: [] }
    expect(workcardActionHelper.actionsOf(crudl)).toEqual([])
    expect(workcardActionHelper.isActionOnly(crudl)).toBe(false)
    expect(workcardActionHelper.isActionOnly({ ...crudl, operations: [] })).toBe(false)
    expect(workcardActionHelper.isActionOnly(ASK_GROUP)).toBe(true)
    // Absent operations beside actions read as none: a group that never had actions keeps its legacy reading.
    expect(workcardActionHelper.isActionOnly({ actions: ASK_GROUP.actions })).toBe(true)
    // An export over a stored type's CRUDL group serves both.
    expect(workcardActionHelper.isActionOnly({ ...crudl, operations: ['list'], actions: [{ name: 'export', purpose: 'Export deals.', method: 'GET' }] })).toBe(false)
    expect(workcardActionHelper.methodOf({})).toBe(WORKCARD_ACTION_DEFAULT_METHOD)
    expect(workcardActionHelper.methodOf({ method: 'GET' })).toBe('GET')
  })

  test('the design schema accepts actions and refuses a method, a model mode or a key it does not know', () => {
    const validate = ajv.compile(WorkcardDesignSchema)
    expect(validate(design({ api: [ASK_GROUP] }))).toBe(true)
    expect(validate(design({ api: [{ ...ASK_GROUP, actions: null as never }] }))).toBe(true)
    expect(validate(design({ api: [{ ...ASK_GROUP, actions: [{ name: 'ask', purpose: 'x', method: null, model: null }] as never }] }))).toBe(true)
    expect(validate(design({ api: [{ ...ASK_GROUP, actions: [{ name: 'ask', purpose: 'x', method: 'DELETE' }] as never }] }))).toBe(false)
    expect(validate(design({ api: [{ ...ASK_GROUP, actions: [{ name: 'ask', purpose: 'x', model: 'agent' }] as never }] }))).toBe(false)
    expect(validate(design({ api: [{ ...ASK_GROUP, actions: [{ name: '', purpose: 'x' }] }] }))).toBe(false)
    expect(validate(design({ api: [{ ...ASK_GROUP, actions: [{ name: 'ask', purpose: 'x', handler: 'y' }] as never }] }))).toBe(false)
  })

  test('the digest names a group\'s actions only when it has some', () => {
    const crudl: WorkcardDesignApi = { path: 'sources/api/src/app/deal', entity: 'Deal', type: 't', model: '', endpoints: [{ alias: 'deal:list', method: 'GET', path: '/deal', purpose: '' }] }
    expect(workcardDesignHelper.designDigest(design({ api: [crudl] })).split('\n')).toContain('- api sources/api/src/app/deal (Deal): deal:list')
    expect(workcardDesignHelper.designDigest(design({ api: [ASK_GROUP] })).split('\n')).toContain('- api sources/api/src/app/crm-answer (CrmAnswer) actions ask')
  })
})

describe('viable-common — the project\'s granted capabilities', () => {
  const project = ajv.compile(ViableProjectFieldsSchema)

  test('a project card records its grants with provenance; absent and null are none', () => {
    expect(project({})).toBe(true)
    expect(project({ capabilities: null })).toBe(true)
    expect(project({ capabilities: { grants: [CapabilityGrantKey.Model], at: '2026-11-27T10:00:00.000Z', by: 'agent' } })).toBe(true)
    expect(project({ capabilities: { grants: [] } })).toBe(true)
    expect(project({ capabilities: { grants: ['model'], by: null, at: null } })).toBe(true)
  })

  test('refuses an unknown key, a repeated key, another granter or a stray field', () => {
    expect(project({ capabilities: { grants: ['mail'] } })).toBe(false)
    expect(project({ capabilities: { grants: ['model', 'model'] } })).toBe(false)
    expect(project({ capabilities: { grants: ['model'], by: 'owner' } })).toBe(false)
    expect(project({ capabilities: { grants: ['model'], note: 'x' } })).toBe(false)
    expect(project({ capabilities: { at: '2026-11-27' } })).toBe(false)
  })

  test('the planning registry validates it, and the card helper reads it back', () => {
    const registry = makeSchemaRegistry({ version: 1, types: VIABLE_TYPE_SCHEMAS, flows: VIABLE_FLOW_SCHEMAS })
    const fields: ViableProjectFields = { capabilities: { grants: [CapabilityGrantKey.Model], by: 'agent', at: '2026-11-27T10:00:00.000Z' } }
    expect(registry.validator(VIABLE_PROJECT_TYPE)(fields)).toBe(true)
    const card = { id: 'p', kind: WorkcardKind.Project, type: VIABLE_PROJECT_TYPE, fields } as unknown as Workcard
    expect(viableCardHelper.projectFieldsOf(card).capabilities?.grants).toEqual([CapabilityGrantKey.Model])
    expect(workcardCapabilitiesHelper.unionGrantKeys(viableCardHelper.projectFieldsOf(card).capabilities?.grants, ['kv']))
      .toEqual([CapabilityGrantKey.Model, CapabilityGrantKey.Kv])
  })
})

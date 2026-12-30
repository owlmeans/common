/**
 * The flow contract's seam fields (F5, all optional): a step's audience, the entities it creates and reads,
 * its prerequisites, and the contract's entities with their storage and first-record creator. A contract
 * without them still validates (the field set before F5 is unchanged); malformed values are refused.
 */
import { describe, expect, test } from 'bun:test'
import Ajv from 'ajv'
import { ProjectArea } from '../src/areas/consts.js'
import {
  FLOW_PREREQUISITE_KINDS, FLOW_RECORD_REACHES, FLOW_SEED_CREATOR, FlowContractSchema, WorkcardDesignSchema, workcardDesignHelper,
} from '../src/design/index.js'
import type { FlowContract, FlowContractStep, WorkcardDesign } from '../src/design/index.js'
import * as barrel from '../src/index.js'

const ajv = new Ajv({ allErrors: true, strict: false })
const validate = ajv.compile(FlowContractSchema)

const seamed: FlowContract = {
  flows: [{
    id: 'F1',
    steps: [
      {
        text: 'A job seeker uploads a résumé', actor: 'person', screen: 'web:resume-upload', endpoint: 'resume/create', audience: 'user',
        creates: ['resume'], prerequisites: [{ kind: 'config', name: 'UPLOAD_BUCKET', note: 'where résumés are stored' }], criteria: ['C1'],
      },
      {
        text: 'The worker structures it', actor: 'worker', resource: 'resume', reads: ['resume', 'skill'],
        prerequisites: [{ kind: 'record', name: 'resume', note: 'queued' }, { kind: 'credential', name: 'model provider' }, { kind: 'seed', name: 'skill' }],
        criteria: ['C2'],
      },
    ],
  }],
  entities: [
    { name: 'resume', storage: 'resume', creator: 'F1#1' },
    { name: 'skill', storage: 'skill', creator: FLOW_SEED_CREATOR },
    { name: 'note' },
  ],
}

const stepOf = (over: Partial<FlowContractStep> & Record<string, unknown>): FlowContract => ({
  flows: [{ id: 'F1', steps: [{ text: 'x', actor: 'person', criteria: [], ...over } as FlowContractStep] }],
})

describe('flow contract seam fields', () => {
  test('a contract with every seam field validates — alone and on a design', () => {
    expect(validate(seamed)).toBe(true)
    const design: WorkcardDesign = {
      ...workcardDesignHelper.emptyWorkcardDesign({ code: 'US-ABC12', narrative: 'A job seeker uploads a résumé.', area: ProjectArea.User }),
      flow: seamed,
    }
    expect(ajv.compile(WorkcardDesignSchema)(design)).toBe(true)
  })

  test('every field is optional: a contract from before F5 and null values validate', () => {
    expect(validate({ flows: [{ id: 'F1', steps: [{ text: 'x', actor: 'person', screen: 'web:home', criteria: ['C1'] }] }] })).toBe(true)
    expect(validate({ ...seamed, entities: null })).toBe(true)
    expect(validate(stepOf({ audience: null, creates: null, reads: null, prerequisites: null }))).toBe(true)
    expect(validate({ flows: [], entities: [{ name: 'task', storage: null, creator: null }] })).toBe(true)
  })

  test('an entity may say how people reach its records, in the three words there are', () => {
    for (const reach of [...FLOW_RECORD_REACHES, null]) expect(validate({ flows: [], entities: [{ name: 'task', reach }] })).toBe(true)
    expect(FLOW_RECORD_REACHES).toEqual(['mount', 'endpoints', 'private'])
    expect(validate({ flows: [], entities: [{ name: 'task', reach: 'own' }] })).toBe(false)
  })

  test('refuses an empty audience or name, an unknown prerequisite kind, and extra keys', () => {
    expect(validate(stepOf({ audience: '' }))).toBe(false)
    expect(validate(stepOf({ creates: [''] }))).toBe(false)
    expect(validate(stepOf({ reads: 'task' }))).toBe(false)
    expect(validate(stepOf({ prerequisites: [{ kind: 'license', name: 'x' }] }))).toBe(false)
    expect(validate(stepOf({ prerequisites: [{ kind: 'record' }] }))).toBe(false)
    expect(validate(stepOf({ prerequisites: [{ kind: 'record', name: 'task', extra: 1 }] }))).toBe(false)
    expect(validate({ flows: [], entities: [{ storage: 'task' }] })).toBe(false)
    expect(validate({ flows: [], entities: [{ name: 'task', owner: 'x' }] })).toBe(false)
  })

  test('the kinds and the seed creator are exported through the barrel', () => {
    expect(FLOW_PREREQUISITE_KINDS).toEqual(['record', 'config', 'credential', 'seed'])
    expect((barrel as Record<string, unknown>).FLOW_PREREQUISITE_KINDS).toBe(FLOW_PREREQUISITE_KINDS)
    expect((barrel as Record<string, unknown>).FLOW_SEED_CREATOR).toBe('seed')
  })
})

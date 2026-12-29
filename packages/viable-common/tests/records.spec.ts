import { describe, expect, test } from 'bun:test'
import Ajv from 'ajv'
import { makeSchemaRegistry, SpecificationFormat, specificationHelper, WorkcardKind } from '@owlmeans/planning'
import {
  AttributeType, EntityKind, RECORD_CATEGORY, RECORD_KINDS, RECORD_RELATIONSHIP, RECORD_SCHEMAS, RECORD_TYPE, RecordAuthor, recordHelper,
  RecordKind, RecordState, RelationCardinality, RelationKind, TestRecordLevel, TestRecordState,
  VIABLE_FLOW_SCHEMAS, VIABLE_PROJECT_TYPE, VIABLE_PROJECT_TYPE_SCHEMA, VIABLE_SPEC_TYPE, VIABLE_TYPE_SCHEMAS, VIABLE_WORK_TYPE_SCHEMAS,
  VIABLE_WORK_TYPES,
  type EntityRecord, type LayoutRecord, type ProjectRecordOf, type ScreenRecord, type TestRecord,
} from '../src/index.js'

const origin = { by: RecordAuthor.Agent, card: 'US-ABC12' }

const entity: EntityRecord = {
  version: 1, key: 'gear-item', origin, name: 'GearItem', description: 'A piece of gear on the shelf', kind: EntityKind.Record,
  attributes: [
    { name: 'name', type: AttributeType.String, required: true, rules: { max: 120 } },
    { name: 'condition', type: AttributeType.Enum, required: true, values: ['new', 'good', 'worn'], default: 'good' },
    { name: 'borrower', type: AttributeType.Reference, required: false, ref: 'member' },
  ],
  relations: [{ to: 'member', kind: RelationKind.References, cardinality: RelationCardinality.One }],
  state: RecordState.Proposed,
}
const screen: ScreenRecord = {
  version: 1, key: 'gear-list', origin, title: 'Gear', app: 'main', area: 'user', purpose: 'See the gear', behaviour: 'Lists the gear',
  entities: ['gear-item'], actions: [{ name: 'Add', does: 'Opens the form' }], transitions: [{ on: 'Add', to: 'gear-form' }],
  state: RecordState.Agreed,
}
const layout: LayoutRecord = {
  version: 1, key: 'user-shell', origin, title: 'Member shell', app: 'main', pattern: 'list with a detail',
  regions: [{ name: 'content', purpose: 'The screen' }], state: RecordState.Built,
}
const scenario: TestRecord = {
  version: 1, key: 'add-gear', origin, title: 'A member adds gear', level: TestRecordLevel.Integration, scenario: 'Post, then read back',
  criteria: ['US-ABC12/C1'], covers: { entities: ['gear-item'] }, state: TestRecordState.Planned,
}
const samples: ProjectRecordOf = {
  [RecordKind.Entity]: entity, [RecordKind.Screen]: screen, [RecordKind.Layout]: layout, [RecordKind.Test]: scenario,
}

describe('viable-common - project records', () => {
  test('every kind has a document slot of its own type, many per project, and a link from every work type', () => {
    const registry = makeSchemaRegistry({ types: VIABLE_TYPE_SCHEMAS, flows: VIABLE_FLOW_SCHEMAS })
    for (const kind of RECORD_KINDS) {
      const slot = VIABLE_PROJECT_TYPE_SCHEMA.specifications.find(entry => entry.category === RECORD_CATEGORY[kind])
      expect(slot).toEqual(expect.objectContaining({ format: SpecificationFormat.Json, multiple: true, revisioned: true }))
      expect(specificationHelper.specificationTypeOf(registry, VIABLE_PROJECT_TYPE, slot)).toBe(RECORD_TYPE[kind])
      expect(registry.type(RECORD_TYPE[kind])?.kind).toBe(WorkcardKind.Specification)
      for (const type of VIABLE_WORK_TYPE_SCHEMAS) {
        expect(type.relationships).toContainEqual({
          name: RECORD_RELATIONSHIP[kind], from: [...VIABLE_WORK_TYPES], to: [RECORD_TYPE[kind]], multiple: true,
        })
      }
    }
    // A slot that names no type still finds the one document type of the platform.
    expect(specificationHelper.specificationTypeOf(registry, VIABLE_PROJECT_TYPE)).toBe(VIABLE_SPEC_TYPE)
  })

  test('the schemas take a whole record and refuse a key that is no key, an unknown field and another version', () => {
    const ajv = new Ajv({ strict: false })
    for (const kind of RECORD_KINDS) {
      const check = ajv.compile(RECORD_SCHEMAS[kind])
      const sample = samples[kind]
      expect([kind, check(sample), check.errors]).toEqual([kind, true, null])
      expect(check({ ...sample, key: 'Gear Item' })).toBe(false)
      expect(check({ ...sample, extra: 1 })).toBe(false)
      expect(check({ ...sample, version: 2 })).toBe(false)
    }
  })

  test('a name gives its key, and a record its line of the index', () => {
    expect(['OrderItem', 'Gear list', '  42 Things ', 'Préstamo'].map(recordHelper.keyOf))
      .toEqual(['order-item', 'gear-list', 'things', 'prestamo'])
    expect(recordHelper.indexOf(RecordKind.Entity, entity)).toEqual({
      kind: RecordKind.Entity, key: 'gear-item', title: 'GearItem', state: 'proposed', hint: 'name, condition, borrower',
    })
    expect(recordHelper.indexOf(RecordKind.Screen, screen).hint).toBe('main/user')
    expect(recordHelper.kindOf('layout')).toBe(RecordKind.Layout)
    expect(recordHelper.kindOf('vision')).toBeNull()
  })
})

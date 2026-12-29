import type { JSONSchemaType } from 'ajv'
import {
  ATTRIBUTE_NAME_PATTERN, AttributeType, EntityKind, RECORD_KEY_MAX, RECORD_KEY_PATTERN, RECORD_VERSION, RecordAuthor, RecordKind,
  RecordState, RelationCardinality, RelationKind, TestRecordLevel, TestRecordState,
} from './consts.js'
import type { AttributeRecord, EntityRecord, LayoutRecord, ScreenRecord, TestRecord } from './types.js'

const key = { type: 'string', pattern: RECORD_KEY_PATTERN, maxLength: RECORD_KEY_MAX } as const
const text = { type: 'string', minLength: 1 } as const
const optional = { type: 'string', nullable: true } as const
const flag = { type: 'boolean', nullable: true } as const
const texts = { type: 'array', items: text } as const
const optionalTexts = { type: 'array', items: text, nullable: true } as const
const version = { type: 'integer', const: RECORD_VERSION } as const

/** Agents fill records in and see nothing but the schema: what a name does not say is told here. */
const said = <T extends object>(schema: T, description: string) => ({ ...schema, description })

const origin = {
  type: 'object',
  properties: { by: { type: 'string', enum: Object.values(RecordAuthor) }, card: optional },
  required: ['by'],
  additionalProperties: false,
} as const

// Record-element schemas: hand-written and cast, optional keys nullable.
export const AttributeRecordSchema = {
  type: 'object',
  title: 'AttributeRecord',
  properties: {
    name: said({ type: 'string', pattern: ATTRIBUTE_NAME_PATTERN }, 'as the code spells it'),
    type: { type: 'string', enum: Object.values(AttributeType) },
    required: { type: 'boolean' },
    description: optional,
    list: said(flag, 'holds several values'),
    unique: flag,
    default: {},
    values: said(optionalTexts, 'the values of an enum'),
    ref: said({ ...key, nullable: true }, 'the key of the entity a reference points to'),
    rules: {
      type: 'object',
      nullable: true,
      properties: {
        min: { type: 'number', nullable: true }, max: { type: 'number', nullable: true }, pattern: optional, format: optional,
      },
      required: [],
      additionalProperties: false,
    },
    sensitive: said(flag, 'never shown to a person who does not own it, never logged'),
    computed: said(flag, 'derived, never written by a person'),
    aliases: said(optionalTexts, 'what people also call it'),
  },
  required: ['name', 'type', 'required'],
  additionalProperties: false,
} as unknown as JSONSchemaType<AttributeRecord>

export const EntityRecordSchema = {
  type: 'object',
  title: 'EntityRecord',
  properties: {
    version, key, origin,
    name: said(text, 'as the code names the type'),
    description: said({ type: 'string' }, 'what it is in the business'),
    kind: { type: 'string', enum: Object.values(EntityKind) },
    attributes: { type: 'array', items: AttributeRecordSchema },
    relations: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          to: said(key, 'the key of the other entity'),
          kind: { type: 'string', enum: Object.values(RelationKind) },
          cardinality: { type: 'string', enum: Object.values(RelationCardinality) },
          description: optional,
        },
        required: ['to', 'kind', 'cardinality'],
        additionalProperties: false,
      },
    },
    tenanted: said(flag, 'kept apart per organization'),
    lifecycle: said(optionalTexts, 'the states it moves through, in order'),
    package: said(optional, 'the package an adopted entity belongs to'),
    paths: said(optionalTexts, 'where the code declares it'),
    state: { type: 'string', enum: Object.values(RecordState) },
  },
  required: ['version', 'key', 'origin', 'name', 'description', 'kind', 'attributes', 'relations', 'state'],
  additionalProperties: false,
} as unknown as JSONSchemaType<EntityRecord>

export const ScreenRecordSchema = {
  type: 'object',
  title: 'ScreenRecord',
  properties: {
    version, key, origin,
    title: text,
    app: text,
    area: text,
    section: said(optional, 'the entry of the menu it stands under'),
    route: said(optional, 'its path in the area'),
    alias: said(optional, 'the entrypoint that opens it'),
    layout: said({ ...key, nullable: true }, 'the key of its layout'),
    purpose: said({ type: 'string' }, 'what a person comes here for'),
    behaviour: said({ type: 'string' }, 'what it shows and how it answers what a person does'),
    look: said(optional, 'what is particular about how it looks'),
    states: said(optionalTexts, 'what else it can show: empty, loading, refused'),
    entities: said({ type: 'array', items: key }, 'the keys of the entities it shows or changes'),
    actions: {
      type: 'array',
      items: {
        type: 'object',
        properties: { name: text, does: { type: 'string' }, action: said(optional, 'the action of the architect\'s sheet it calls') },
        required: ['name', 'does'],
        additionalProperties: false,
      },
    },
    transitions: said({
      type: 'array',
      items: {
        type: 'object', properties: { on: text, to: said(text, 'the key of another screen, or an address outside') }, required: ['on', 'to'],
        additionalProperties: false,
      },
    }, 'only what leaves this screen; whatever happens on it is its behaviour and its states'),
    access: said(optional, 'who may open it'),
    path: said(optional, 'the file that draws it, once there is one'),
    state: { type: 'string', enum: Object.values(RecordState) },
  },
  required: ['version', 'key', 'origin', 'title', 'app', 'area', 'purpose', 'behaviour', 'entities', 'actions', 'transitions', 'state'],
  additionalProperties: false,
} as unknown as JSONSchemaType<ScreenRecord>

export const LayoutRecordSchema = {
  type: 'object',
  title: 'LayoutRecord',
  properties: {
    version, key, origin,
    title: text,
    app: text,
    area: optional,
    pattern: said(text, 'what kind of arrangement it is: a board, a list with a detail, a wizard'),
    regions: {
      type: 'array',
      items: {
        type: 'object', properties: { name: text, purpose: said({ type: 'string' }, 'what stands there') },
        required: ['name', 'purpose'], additionalProperties: false,
      },
    },
    navigation: said(optional, 'how a person moves between the screens that share it'),
    responsive: said(optional, 'what changes on a phone and on a tablet'),
    path: said(optional, 'the file that draws it, once there is one'),
    state: { type: 'string', enum: Object.values(RecordState) },
  },
  required: ['version', 'key', 'origin', 'title', 'app', 'pattern', 'regions', 'state'],
  additionalProperties: false,
} as unknown as JSONSchemaType<LayoutRecord>

export const TestRecordSchema = {
  type: 'object',
  title: 'TestRecord',
  properties: {
    version, key, origin,
    title: text,
    level: { type: 'string', enum: Object.values(TestRecordLevel) },
    scenario: said({ type: 'string' }, 'what it does and what must be true, in steps'),
    app: optional,
    file: optional,
    name: said(optional, 'the name of the test in its file'),
    criteria: said(texts, 'the criteria it proves, each as <card code>/<criterion id>'),
    waits: {
      type: 'array',
      nullable: true,
      description: 'criteria it proves once another card is built',
      items: { type: 'object', properties: { criterion: text, card: text, why: text }, required: ['criterion', 'card', 'why'], additionalProperties: false },
    },
    covers: {
      type: 'object',
      properties: {
        entities: said(optionalTexts, 'by key'), screens: said(optionalTexts, 'by key'), endpoints: said(optionalTexts, 'by alias'),
      },
      required: [],
      additionalProperties: false,
    },
    state: { type: 'string', enum: Object.values(TestRecordState) },
    last: {
      type: 'object',
      nullable: true,
      properties: {
        runId: text, at: text, passed: { type: 'boolean' }, ms: { type: 'number', nullable: true }, message: optional,
      },
      required: ['runId', 'at', 'passed'],
      additionalProperties: false,
    },
  },
  required: ['version', 'key', 'origin', 'title', 'level', 'scenario', 'criteria', 'covers', 'state'],
  additionalProperties: false,
} as unknown as JSONSchemaType<TestRecord>

/** The body schema of each kind of record. */
export const RECORD_SCHEMAS: Readonly<Record<RecordKind, object>> = Object.freeze({
  [RecordKind.Entity]: EntityRecordSchema,
  [RecordKind.Screen]: ScreenRecordSchema,
  [RecordKind.Layout]: LayoutRecordSchema,
  [RecordKind.Test]: TestRecordSchema,
})

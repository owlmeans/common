import { ViableRelationship, ViableSpecCategory } from '../planning/consts.js'

export const RECORD_VERSION = 1

/** The kinds of record a project keeps about itself — each a document of its project card. */
export enum RecordKind {
  Entity = 'entity',
  Screen = 'screen',
  Layout = 'layout',
  Test = 'test',
}

/** What an entity is to the product. */
export enum EntityKind {
  /** Stored, with an identity of its own. */
  Record = 'record',
  /** A value inside another entity. */
  Value = 'value',
  /** Read from others, never stored. */
  View = 'view',
  /** Owned by an OwlMeans package. */
  Adopted = 'adopted',
}

export enum AttributeType {
  String = 'string',
  Text = 'text',
  Integer = 'integer',
  Number = 'number',
  Boolean = 'boolean',
  Date = 'date',
  Datetime = 'datetime',
  Money = 'money',
  Enum = 'enum',
  Reference = 'reference',
  Json = 'json',
  File = 'file',
  Email = 'email',
  Url = 'url',
}

export enum RelationKind {
  Owns = 'owns',
  References = 'references',
  Contains = 'contains',
}

export enum RelationCardinality {
  One = 'one',
  Many = 'many',
}

/** How far an entity, a screen or a layout has got. */
export enum RecordState {
  Proposed = 'proposed',
  Agreed = 'agreed',
  Built = 'built',
  Retired = 'retired',
}

export enum TestRecordLevel {
  Integration = 'integration',
  E2e = 'e2e',
}

export enum TestRecordState {
  Planned = 'planned',
  Written = 'written',
  Stable = 'stable',
  Failing = 'failing',
  Quarantined = 'quarantined',
  Retired = 'retired',
}

export enum RecordAuthor {
  Agent = 'agent',
  Person = 'person',
}

/** A record's key: the stable name it is linked by, whatever it is called later. */
export const RECORD_KEY_PATTERN = '^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$'
export const RECORD_KEY_MAX = 96
/** An attribute's name, as the code spells it. */
export const ATTRIBUTE_NAME_PATTERN = '^[a-z][A-Za-z0-9]*$'

export const RECORD_REVISIONS_KEPT = 10

export const RECORD_CATEGORY: Readonly<Record<RecordKind, ViableSpecCategory>> = Object.freeze({
  [RecordKind.Entity]: ViableSpecCategory.Entity,
  [RecordKind.Screen]: ViableSpecCategory.Screen,
  [RecordKind.Layout]: ViableSpecCategory.Layout,
  [RecordKind.Test]: ViableSpecCategory.Test,
})

/** The planning type of a record's document. */
export const RECORD_TYPE: Readonly<Record<RecordKind, string>> = Object.freeze({
  [RecordKind.Entity]: 'viable:record:entity',
  [RecordKind.Screen]: 'viable:record:screen',
  [RecordKind.Layout]: 'viable:record:layout',
  [RecordKind.Test]: 'viable:record:test',
})

/** How a work card names the records it deals with. */
export const RECORD_RELATIONSHIP: Readonly<Record<RecordKind, ViableRelationship>> = Object.freeze({
  [RecordKind.Entity]: ViableRelationship.UsesEntity,
  [RecordKind.Screen]: ViableRelationship.UsesScreen,
  [RecordKind.Layout]: ViableRelationship.UsesLayout,
  [RecordKind.Test]: ViableRelationship.VerifiedBy,
})

export const RECORD_KINDS: readonly RecordKind[] = Object.freeze(Object.values(RecordKind))
export const RECORD_CATEGORIES: readonly ViableSpecCategory[] = Object.freeze(Object.values(RECORD_CATEGORY))
export const RECORD_TYPES: readonly string[] = Object.freeze(Object.values(RECORD_TYPE))

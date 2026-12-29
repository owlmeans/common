import type { FlowValue } from '../flow/types.js'
import type {
  AttributeType, EntityKind, RecordAuthor, RecordKind, RecordState, RelationCardinality, RelationKind, TestRecordLevel, TestRecordState,
} from './consts.js'

export interface RecordOrigin {
  by: RecordAuthor
  /** The code of the card it was first written for. */
  card?: string
}

/** What every project record holds. */
export interface ProjectRecordBase {
  version: number
  /** Kebab case, unique within its kind; survives a rename. */
  key: string
  origin: RecordOrigin
}

export interface AttributeRules {
  min?: number
  max?: number
  pattern?: string
  format?: string
}

export interface AttributeRecord {
  /** As the code spells it. */
  name: string
  type: AttributeType
  required: boolean
  description?: string
  /** Holds several values. */
  list?: boolean
  unique?: boolean
  default?: FlowValue
  /** An enum's values. */
  values?: string[]
  /** A reference's entity, by key. */
  ref?: string
  rules?: AttributeRules
  /** Never shown to a person who does not own it, never logged. */
  sensitive?: boolean
  /** Derived, never written by a person. */
  computed?: boolean
  /** What people also call it. */
  aliases?: string[]
}

export interface EntityRelation {
  /** The other entity, by key. */
  to: string
  kind: RelationKind
  cardinality: RelationCardinality
  description?: string
}

export interface EntityRecord extends ProjectRecordBase {
  /** As the code names the type. */
  name: string
  description: string
  kind: EntityKind
  attributes: AttributeRecord[]
  relations: EntityRelation[]
  /** Kept apart per organization. */
  tenanted?: boolean
  /** The states it moves through, in order. */
  lifecycle?: string[]
  /** The package an adopted entity belongs to. */
  package?: string
  /** Where the code declares it. */
  paths?: string[]
  state: RecordState
}

export interface ScreenAction {
  name: string
  does: string
  /** The action of the architect's sheet it calls. */
  action?: string
}

export interface ScreenTransition {
  on: string
  /** A screen, by key, or an outside address. */
  to: string
}

export interface ScreenRecord extends ProjectRecordBase {
  title: string
  app: string
  area: string
  section?: string
  route?: string
  /** The entrypoint that opens it. */
  alias?: string
  /** Its layout, by key. */
  layout?: string
  purpose: string
  behaviour: string
  look?: string
  /** Empty, loading, refused — the states it shows. */
  states?: string[]
  /** Entities it shows or changes, by key. */
  entities: string[]
  actions: ScreenAction[]
  transitions: ScreenTransition[]
  /** Who may open it. */
  access?: string
  path?: string
  state: RecordState
}

export interface LayoutRegion {
  name: string
  purpose: string
}

export interface LayoutRecord extends ProjectRecordBase {
  title: string
  app: string
  area?: string
  /** What kind of arrangement it is: a board, a list with a detail, a wizard. */
  pattern: string
  regions: LayoutRegion[]
  navigation?: string
  responsive?: string
  path?: string
  state: RecordState
}

export interface TestCoverage {
  /** By key. */
  entities?: string[]
  /** By key. */
  screens?: string[]
  /** By alias. */
  endpoints?: string[]
}

export interface TestLastRun {
  runId: string
  at: string
  passed: boolean
  ms?: number
  /** The first failure's message, bounded. */
  message?: string
}

/** A criterion no test can prove before another card of the project is built. */
export interface WaitingCriterion {
  /** `<card code>/<criterion id>`. */
  criterion: string
  /** The code of the card that brings what it asks for. */
  card: string
  why: string
}

export interface TestRecord extends ProjectRecordBase {
  title: string
  level: TestRecordLevel
  /** What it does and what must be true, told in steps. */
  scenario: string
  app?: string
  file?: string
  /** The test's own name in the file. */
  name?: string
  /** `<card code>/<criterion id>`. */
  criteria: string[]
  /** What it would prove as well, once the card it waits for is built. */
  waits?: WaitingCriterion[]
  covers: TestCoverage
  state: TestRecordState
  last?: TestLastRun
}

export interface ProjectRecordOf {
  [RecordKind.Entity]: EntityRecord
  [RecordKind.Screen]: ScreenRecord
  [RecordKind.Layout]: LayoutRecord
  [RecordKind.Test]: TestRecord
}

// Kept as a type: a union.
export type ProjectRecord = ProjectRecordOf[RecordKind]

/** A record as its store holds it. */
export interface StoredRecord<K extends RecordKind = RecordKind> {
  /** The document's id — what a card links to. */
  id: string
  kind: K
  key: string
  body: ProjectRecordOf[K]
  revision?: number
  /** The document's sequence number: a write names the one it read. */
  seq?: number
  updatedAt?: string
}

/** One line of the records index a step sees. */
export interface RecordIndexEntry {
  kind: RecordKind
  key: string
  title: string
  state: string
  hint?: string
}

/** What the project knows about itself — a step reads from it what it can rely on and what it must read from the code. */
export interface KnowledgeProfile {
  /** Records present, by kind. */
  records: Record<RecordKind, number>
  specification: boolean
  designSystem: boolean
  /** The role specifications the card holds, by category. */
  specs: string[]
  /** The card holds the architect's action sheet. */
  actions: boolean
  /** The card holds a design index. */
  design: boolean
  acceptance: boolean
  /** Test files found in the tree. */
  testFiles?: number
}

import type { FlowValue } from '../../flow/types.js'
import type { ProjectRecord, RecordIndexEntry } from '../../records/types.js'
import type { RecordKind } from '../../records/consts.js'

/** The project's records, all kinds or one (`connect.records.list`). */
export interface ConnectRecordsQuery {
  kind?: RecordKind
}

/** The record a record route addresses: its kind and its key, under its project. */
export interface ConnectRecordParams {
  id: string
  kind: RecordKind
  key: string
}

/** Every record the project keeps, one line each: `connect.records.get` reads one whole. */
export interface ConnectRecordsView {
  items: RecordIndexEntry[]
}

/** One record as the platform holds it. */
export interface ConnectRecordView {
  kind: RecordKind
  key: string
  /** What a save names as `expect`: the state of the record its writer read. */
  seq: number
  revision: number
  updatedAt?: string
  record: ProjectRecord
  /** The codes of the work cards that use it (a test: that it verifies). */
  cards: string[]
}

/**
 * A record written whole (`connect.records.save`). What the platform keeps itself — the key, the version, who wrote it
 * first, how far it got, a test's last run — is no part of it and is kept as stored; a member of that name is ignored.
 */
export interface ConnectRecordSaveBody {
  record: Record<string, FlowValue>
  /** The `seq` of the record this one replaces; `null` for a new record. */
  expect: number | null
}

/** What a save did: written, or `saved: false` with the record as somebody else has left it meanwhile (`null`: it is gone). */
export interface ConnectRecordSaved {
  saved: boolean
  record: ConnectRecordView | null
}

export interface ConnectRecordRemoved {
  removed: boolean
}

import type { ConnectCardFlow, ConnectRecordSaved, ConnectRecordsView, ConnectRecordView, FlowValue, RecordKind } from '@owlmeans/viable-common'
import type { ConnectorApi } from '../../types.js'

/** What a caller gives for a record: its own content, the platform's members left out. */
export interface RecordContent extends Record<string, FlowValue> {}

/**
 * How the connector's tools speak about what a project knows about itself — its entities, screens, layouts and tests —
 * and about the steps a card's runs went through.
 */
export interface RecordsToolHelper {
  /** The record routes of this connector, or `null` when it was written before them. */
  routesOf: (api: ConnectorApi) => NonNullable<ConnectorApi['records']> | null
  /** The key a new record gets from its name or title; empty when it has none a key can be spelled from. */
  keyOf: (content: RecordContent) => string
  /** The content with the lists its kind always holds: what a caller left out is empty, never missing. */
  contentOf: (kind: RecordKind, content: RecordContent) => RecordContent
  /** The platform says there is no such record. */
  absent: (error: unknown) => boolean
  renderList: (view: ConnectRecordsView, kind?: RecordKind) => string
  /** One record: where it stands, who uses it, its body whole, and what a change of it names. */
  renderRecord: (view: ConnectRecordView) => string
  /** What a save did: written, or how the record stands that somebody else wrote meanwhile. */
  renderSaved: (kind: RecordKind, key: string, saved: ConnectRecordSaved, created: boolean) => string
  /** The runs of a card, each with its steps done, the one it is at and those ahead. */
  renderFlow: (code: string, flow: ConnectCardFlow) => string
}

import type { RecordKind } from '../consts.js'
import type { ProjectRecord, ProjectRecordOf, RecordIndexEntry } from '../types.js'

export interface RecordHelper {
  /** The key a name gives: `OrderItem` → `order-item`. */
  keyOf: (name: string) => string
  /** What a person calls the record. */
  titleOf: (record: ProjectRecord) => string
  kindOf: (category: string) => RecordKind | null
  indexOf: <K extends RecordKind>(kind: K, record: ProjectRecordOf[K]) => RecordIndexEntry
  /** A person's edit as it counts: a test whose scenario, level or coverage changed waits to be written again. */
  edited: <K extends RecordKind>(kind: K, stored: ProjectRecordOf[K] | null, next: ProjectRecordOf[K]) => ProjectRecordOf[K]
}

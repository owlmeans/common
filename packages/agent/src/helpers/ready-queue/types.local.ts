import type { ReadyItem, ReadySkipReason } from './types.js'

/** Where one item stands inside a run of the queue. */
export type ReadyRecordStatus = 'pending' | 'running' | 'done' | 'failed' | 'skipped'

/** One item and everything a run learns about it. */
export interface ReadyRecord<T, R> {
  item: ReadyItem<T>
  status: ReadyRecordStatus
  result?: R
  error?: Error
  reason?: ReadySkipReason
  blockedBy?: string[]
  readyAt?: number
  startedAt?: number
  endedAt?: number
}

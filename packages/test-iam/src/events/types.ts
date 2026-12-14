import type { IamMockEvent } from '../types.js'

/** The mock's event log: bounded, oldest first. */
export interface IamMockEventLog {
  /** Record one event; the timestamp is added. */
  record: (event: Omit<IamMockEvent, 'at'>) => void
  list: () => IamMockEvent[]
}

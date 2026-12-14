import { IAM_MOCK_EVENT_LIMIT } from './consts.js'
import type { IamMockEvent } from './types.js'
import type { IamMockEventLog } from './events/types.js'

export const makeIamMockEventLog = (initial: IamMockEvent[] = []): IamMockEventLog => {
  const events: IamMockEvent[] = initial.slice(-IAM_MOCK_EVENT_LIMIT)

  const record = (event: Omit<IamMockEvent, 'at'>): void => {
    events.push({ at: new Date().toISOString(), ...event })
    if (events.length > IAM_MOCK_EVENT_LIMIT) {
      events.splice(0, events.length - IAM_MOCK_EVENT_LIMIT)
    }
  }

  const list = (): IamMockEvent[] => events.map(event => ({ ...event }))

  return { record, list }
}

/** The marks while they are read: per kind, the highest number seen so far. */
export interface IdMarks {
  flows: number
  criteria: number
  flowCriteria: Map<string, number>
}

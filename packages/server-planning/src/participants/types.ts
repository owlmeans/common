import type { Assignee, Team } from '@owlmeans/planning'
import type { Criteria } from '@owlmeans/resource'

/** Whose people and teams one facade sees, makes and changes (`PlanningScope.participants`); without it, everybody's. */
export interface ScopeParticipants {
  /** Whether the scope sees only some of them. */
  narrowed: () => boolean
  /** Whether the scope sees this person: marked with one of its marks, or its own actor. */
  seesAssignee: (record: Assignee) => boolean
  /** Whether the scope sees this team: made under its own mark, or standing on a project it names. */
  seesTeam: (record: Team) => Promise<boolean>
  /** What a list of people is narrowed by, before it is paged and counted; nothing where the scope sees everybody. */
  assigneeCriteria: () => Criteria<Assignee>[]
  /** The same of a list of teams. */
  teamCriteria: () => Promise<Criteria<Team>[]>
  /** `fields` as a write of this scope leaves them: the stored marks, on a new record its own; one that sees everybody may name others. */
  stamped: (fields: Record<string, unknown>, stored?: Record<string, unknown>) => Record<string, unknown>
  /** The record as the scope reads it: of the marks, only those it sees. */
  shown: <R extends Assignee | Team>(record: R) => R
  /** The fields of somebody known already who now belongs to this scope as well; `null` — they do, or nothing narrows it. */
  joined: (record: Assignee) => Record<string, unknown> | null
  /**
   * A record the scope sees and others see too is theirs as well: read, never changed.
   * @throws {PlanningForbidden}
   */
  assertOwn: (record: Assignee | Team) => void
}

import {
  PlanningForbidden, PlanningResourceKind, PLANNING_PROJECT_TEAM, type PlanningScope, type RelationshipStore,
} from '@owlmeans/planning'
import type { ScopeParticipants } from './participants/types.js'

/**
 * The one reading of `PlanningScope.participants`: the resource facade, the relationship lists and the references a write
 * adds all ask it, so nobody hidden is reached another way.
 */
export const makeScopeParticipants = (scope: PlanningScope, links: () => RelationshipStore | undefined): ScopeParticipants => {
  const participants = scope.participants
  const sees = participants?.sees

  const marksOf = (fields: Record<string, unknown> | undefined): string[] => {
    const marks = participants != null ? fields?.[participants.field] : undefined

    return (Array.isArray(marks) ? marks : [marks]).filter((mark): mark is string => typeof mark === 'string' && mark !== '')
  }

  /** The teams of the projects the scope names. */
  const standing = async (): Promise<string[]> => {
    const projects = scope.projects ?? []
    if (projects.length === 0) return []
    const edges = await links()?.list(
      { entityId: scope.entityId, from: [...projects], type: PLANNING_PROJECT_TEAM, toKind: PlanningResourceKind.Team }, { size: 0 },
    )

    return [...new Set((edges?.items ?? []).map(edge => edge.to))]
  }

  return {
    narrowed: () => sees != null,
    seesAssignee: record => sees == null || (record.id != null && record.id === scope.assigneeId)
      || marksOf(record.fields).some(mark => sees.includes(mark)),
    seesTeam: async record => sees == null || marksOf(record.fields).includes(participants!.own)
      || (record.id != null && (await standing()).includes(record.id)),
    assigneeCriteria: () => sees == null ? [] : [{
      $or: [
        { [`fields.${participants!.field}`]: { $overlaps: [...sees] } },
        ...(scope.assigneeId != null ? [{ id: scope.assigneeId }] : []),
      ],
    }],
    teamCriteria: async () => sees == null ? [] : [{
      $or: [{ [`fields.${participants!.field}`]: { $overlaps: [participants!.own] } }, { id: { $in: await standing() } }],
    }],
    stamped: (fields, stored) => {
      if (participants == null) return fields
      const { [participants.field]: named, ...rest } = fields
      const marks = sees == null && named != null ? marksOf(fields) : stored != null ? stored[participants.field] : [participants.own]

      return marks == null ? rest : { ...rest, [participants.field]: marks }
    },
    shown: record => sees == null || record.fields[participants!.field] == null ? record
      : { ...record, fields: { ...record.fields, [participants!.field]: marksOf(record.fields).filter(mark => sees.includes(mark)) } },
    joined: record => sees == null || marksOf(record.fields).includes(participants!.own) ? null
      : { ...record.fields, [participants!.field]: [...marksOf(record.fields), participants!.own] },
    assertOwn: record => {
      const marks = marksOf(record.fields)
      if (sees != null && (marks.length !== 1 || marks[0] !== participants!.own)) {
        throw new PlanningForbidden(`participants:${record.id}`)
      }
    },
  }
}

import { VIABLE_FEATURE_TYPE, VIABLE_USER_STORY_TYPE, ViableWorkcardStatus, WorkRerunScope } from './consts.js'
import { viableWorkHelper } from './work.js'
import { WORKCARD_BOUND_TWICE_LABEL, WORKCARD_UNDELIVERED_LABELS, WorkcardUndeliveredLabel } from './rerun/consts.js'
import type { WorkRerunHelper } from './rerun/types.js'

export const createWorkRerunHelper = (): WorkRerunHelper => {
  const scopes: readonly WorkRerunScope[] = Object.freeze([WorkRerunScope.Failed, WorkRerunScope.Unfinished])

  /**
   * Whether the warning's summary class over endpoints bound never or twice names an endpoint the warning
   * does not show bound twice — `<label>: <n> — <ref>, <ref>[, … <k> more]`, sections joined by `; `. A
   * section that cannot be read, or that names fewer places than it counts, proves nothing: undelivered.
   */
  const unboundIn = (text: string, at: number): boolean => {
    const label = WorkcardUndeliveredLabel.EndpointsNotBoundOnce
    const section = text.slice(at + label.length).split('; ')[0] ?? ''
    const parsed = /^:\s*(\d+)\s*—\s*(.+)$/.exec(section.trim())
    if (parsed == null) return true
    const refs = parsed[2]!.split(', ').map(ref => ref.trim())
    if (refs.length < Number(parsed[1]) || refs.some(ref => ref === '' || ref.startsWith('…'))) return true

    return refs.some(ref => !text.includes(`${WORKCARD_BOUND_TWICE_LABEL} — \`${ref}\``.toLowerCase()))
  }

  const matchedIn = (warning: string): string[] => {
    const text = warning.toLowerCase()

    return WORKCARD_UNDELIVERED_LABELS.filter(label => {
      const at = text.indexOf(label.toLowerCase())
      if (at < 0) return false

      return label !== WorkcardUndeliveredLabel.EndpointsNotBoundOnce || unboundIn(text, at)
    })
  }

  const undeliveredOf: WorkRerunHelper['undeliveredOf'] = member => {
    const fields = member.fields ?? {}
    if (Array.isArray(fields.undelivered)) {
      return fields.undelivered.filter((label): label is string => typeof label === 'string' && label.trim() !== '')
    }

    return typeof fields.warning === 'string' ? matchedIn(fields.warning) : []
  }

  const isUndelivered: WorkRerunHelper['isUndelivered'] = member => undeliveredOf(member).length > 0

  const isScope: WorkRerunHelper['isScope'] = (value): value is WorkRerunScope =>
    typeof value === 'string' && scopes.includes(value as WorkRerunScope)

  const membersOf: WorkRerunHelper['membersOf'] = (container, members, scope) => members.filter(member => {
    // A feature's planned run builds its user stories; its improvements and tasks are not its to build.
    if (container.type === VIABLE_FEATURE_TYPE && member.type !== VIABLE_USER_STORY_TYPE) return false
    // A member in design or in development is never taken.
    if (viableWorkHelper.isRunning(member.status)) return false
    // Built code stands behind a member in its test stage (developed): its tests continue it, never a rebuild.
    if (viableWorkHelper.isTestStage(member.status)) return false
    // A completed member that left a feature undelivered is built again, like a failed one.
    if (member.status === ViableWorkcardStatus.Completed) return isUndelivered(member)
    // A failed design counts as failed.
    if (scope === WorkRerunScope.Failed) return viableWorkHelper.isFailed(member.status)

    // Unfinished: planned, design-failed, designed, failed and gaps alike.
    return true
  })

  const blockOf: WorkRerunHelper['blockOf'] = (container, members) => {
    if (viableWorkHelper.isRunning(container.status)) return 'running'
    if (members.some(member => viableWorkHelper.isRunning(member.status))) return 'member'

    return null
  }

  const scopesOf: WorkRerunHelper['scopesOf'] = (container, members) => blockOf(container, members) != null
    ? []
    : scopes.filter(scope => membersOf(container, members, scope).length > 0)

  return { membersOf, blockOf, scopesOf, isScope, isUndelivered, undeliveredOf }
}

/** The one re-run reading of the board, the platform's route and the container's run. */
export const workRerunHelper = createWorkRerunHelper()

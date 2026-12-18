import type { Workcard } from '@owlmeans/planning'
import type { WorkRerunScope } from '../consts.js'

/**
 * What a re-run reads of a member: its type, its status and — whether a completed one delivered what it
 * asks for — two of its fields. `fields` is optional so a plain `{ type, status }` still passes (it reads
 * as delivered); a stored card passes as it is.
 */
export interface WorkRerunMember extends Pick<Workcard, 'type' | 'status'> {
  fields?: WorkRerunMemberFields | null
}

/**
 * The two fields a re-run reads, as untrusted data (a card read back from the store or the wire): any
 * other shape reads as absent.
 */
export interface WorkRerunMemberFields {
  /** The card's warning — the undelivered labels are matched in it when `undelivered` is absent. */
  warning?: unknown
  /** The undelivered labels the last run recorded — authoritative when it is an array, `[]` included. */
  undelivered?: unknown
}

// Kept as a type: a closed string union.
/** Why a container offers no re-run — the refusal's word (`ProjectAgentOccupied('rerun:<word>')`, `WorkcardBatchEmpty('rerun:<scope>')`). */
export type WorkRerunBlock = 'running' | 'member'

/**
 * Which members of a container (a spec, a feature) a person's re-run builds — one reading for the board's
 * card menu, the platform's route and the run itself, so the three never disagree about the subset.
 */
export interface WorkRerunHelper {
  /**
   * The members a re-run of `scope` builds, in the order given: `failed` — the failed ones (`failed`,
   * `design-failed` and `gaps`) and the completed ones a run left UNDELIVERED ({@link WorkRerunHelper.isUndelivered});
   * `unfinished` — every one not completed (planned, design-failed, designed, failed or gaps), and the undelivered
   * completed ones. A member that runs (`in-design`, `in-progress`, `in-testing`) is never taken, nor one in its
   * test stage (`developed`: built code stands behind it, its tests continue it — a rebuild would leave it
   * `developed` and the offer would repeat), and a feature takes only its user stories (what a feature's planned
   * run builds; its improvements and tasks are not built by it).
   * `members` are the container's members (their container is `container`).
   */
  membersOf: <T extends WorkRerunMember>(container: Pick<Workcard, 'type'>, members: readonly T[], scope: WorkRerunScope) => T[]

  /**
   * What blocks every re-run of the container now: `running` — the container runs (`in-design` or
   * `in-progress`); `member` — one of its members runs alone (in design or in development). `null` when
   * nothing does.
   */
  blockOf: (container: Pick<Workcard, 'status'>, members: readonly Pick<Workcard, 'status'>[]) => WorkRerunBlock | null

  /**
   * The re-runs the container offers now, in menu order (`failed`, then `unfinished`): none while
   * anything blocks it, else each scope that has members to build.
   */
  scopesOf: (container: Pick<Workcard, 'type' | 'status'>, members: readonly WorkRerunMember[]) => WorkRerunScope[]

  /** Whether a value is a re-run scope (`failed` / `unfinished`). */
  isScope: (value: unknown) => value is WorkRerunScope

  /**
   * Whether the member's last run left a feature the card asks for undelivered — whatever its status
   * (`membersOf` takes a completed one only on this). See {@link WorkRerunHelper.undeliveredOf}.
   */
  isUndelivered: (member: Pick<WorkRerunMember, 'fields'>) => boolean

  /**
   * The undelivered labels of the member's last run. The structured `fields.undelivered` first: an array
   * decides, `[]` included (a run that delivered everything) — its non-empty strings as recorded. Absent,
   * `null` or anything else, the card predates it: the labels of `WORKCARD_UNDELIVERED_LABELS` found in
   * `fields.warning` (case-insensitive), in that list's order — the summary class
   * `endpoints not bound exactly once` only while some endpoint it names is not shown bound twice
   * (`ENDPOINT BOUND TWICE — \`<ref>\``) in the same warning. `[]` for a member that delivered.
   */
  undeliveredOf: (member: Pick<WorkRerunMember, 'fields'>) => string[]
}

import type { Assignee, AssigneeKind, PlanningFacade, PlanningPlugin, PlanningScope, Team } from '@owlmeans/planning'

export interface PlanningAuthIdentity {
  externalId: string
  nickname: string
  kind?: AssigneeKind
  type?: string
  fields?: Record<string, unknown>
}

export interface PlanningAuthOptions {
  /** Trusted, server-scoped facade; never construct from caller-supplied organization ids. */
  planning: () => PlanningFacade
  provider?: string
  humanType?: string
  nonHumanType?: string
  defaultAssignee?: PlanningAuthIdentity
  /**
   * The display name `scopeFor` gives a person's assignee when it CREATES it — asked only while the
   * verified subject has no assignee yet, never for one that exists (a rename is the host's own
   * write). Absent, failing or answering a blank name leaves today's `user-<externalId>`. A name is
   * display text only: the stable provider/subject link alone identifies the person, and a name
   * another assignee already carries gets the externalId suffix.
   */
  nicknameOf?: PlanningAuthNicknameOf
}

/** The name source of {@link PlanningAuthOptions.nicknameOf}, given the trusted scope being resolved. */
export interface PlanningAuthNicknameOf {
  (scope: PlanningScope): Promise<string | undefined> | string | undefined
}

export interface PlanningAuth {
  assigneeFor: (identity: PlanningAuthIdentity) => Promise<Assignee>
  /** Resolves a planning team for a verified external group, without changing group membership. */
  teamFor: (group: { externalId: string, name: string }) => Promise<Team>
  scopeFor: (scope: PlanningScope) => Promise<PlanningScope>
  plugin: PlanningPlugin
}

/** Creation attribution names a creator by its `createdBy` alone: `nicknameOf` is the adapter's `scopeFor` option. */
export interface PlanningAuthPluginOptions extends Omit<PlanningAuthOptions, 'planning' | 'nicknameOf'> {
  name?: string
  order?: number
  owns?: PlanningPlugin['owns']
  attributeCreates?: boolean
}

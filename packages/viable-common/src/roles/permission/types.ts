import type { ProjectArea, ProjectTenancy } from '../../areas/index.js'
import type { PermissionClass } from '../consts.js'

/** What a declaration says about who holds the permission. */
export interface PermissionAsked {
  defaultClass: PermissionClass
  /** It is held inside one organization. */
  tenanted?: boolean
}

/** A declaration as the identity service admits it. */
export interface PermissionFit {
  defaultClass: PermissionClass
  /** The area whose organizations it is held in; `null` when it is held in the application as a whole. */
  bound: ProjectArea | null
}

export interface PermissionFitHelper {
  /**
   * An owner or a member is one of an organization, so where nobody acts in one such a permission is held by nobody until it is
   * granted. `user` is everybody who is signed in and is never held inside an organization: there it means its members.
   */
  fit: (asked: PermissionAsked, tenancy?: Partial<ProjectTenancy> | null) => PermissionFit
}

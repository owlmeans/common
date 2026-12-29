import type { UXTransitionType } from "./consts.js"

export interface UXTransition {
  from: string
  to: string
  initiator: string
  action: string
  type: UXTransitionType
}

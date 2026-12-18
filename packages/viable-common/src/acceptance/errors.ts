import { ResilientError } from '@owlmeans/error'
import type { AcceptanceSliceIssue } from './slices/types.js'

export class AcceptanceError extends ResilientError {
  public static override typeName = `ViableAcceptance${ResilientError.typeName}`

  constructor(message: string = 'error') {
    super(AcceptanceError.typeName, `viable-acceptance:${message}`)
  }
}

/**
 * An acceptance document whose flows have no build order: a circle of dependencies or a dangling
 * `dependsOn`. A validation error — the approval (G1) lists the same issues as open.
 */
export class AcceptanceSlicesInvalid extends AcceptanceError {
  public static override typeName = `SlicesInvalid${AcceptanceError.typeName}`

  /** What makes the order impossible (empty when rebuilt from its marshalled form). */
  public readonly issues: AcceptanceSliceIssue[]

  /** Built from the issues; a string is the marshalled message being rebuilt. */
  constructor(issues: readonly AcceptanceSliceIssue[] | string = []) {
    super(typeof issues === 'string' ? issues : `slices-invalid:${issues.map(issue => issue.kind === 'dangling'
      ? `dangling ${issue.flows.join(',')}>${issue.missing ?? ''}`
      : `cycle ${issue.flows.join(',')}`).join(';')}`)
    this.type = AcceptanceSlicesInvalid.typeName
    this.issues = typeof issues === 'string' ? [] : issues.map(issue => ({ ...issue, flows: [...issue.flows] }))
  }
}

ResilientError.registerErrorClass(AcceptanceSlicesInvalid)

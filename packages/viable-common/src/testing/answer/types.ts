import type { CheckJobError, TestStackError } from '../consts.js'

/**
 * A refused or failed slot-runtime answer's `error`, read: `<domain>:<code>: <reason>` — what every executor (the
 * publisher in a slot, the SDK on a laptop) answers a check-job, test-stack or browser command with.
 */
export interface CheckJobAnswerRefusal {
  /** Who refused: `check-job`, `test-stack`, `browser`. */
  domain: string
  /**
   * The code every domain shares — a {@link CheckJobError}'s part after its domain (`invalid`, `unknown`, `busy`,
   * `refused`, `unavailable`, `failed`); a code no executor declares is returned as written.
   */
  code: string
  /** The runtime's own words after the prefix; `''` when there are none. */
  reason: string
}

/** The one reading of the executors' refusal prefix, owned by the protocol that declares it. Pure. */
export interface CheckJobAnswerHelper {
  /**
   * `error` read as `<domain>:<code>` followed by `: <reason>`, a space and the reason, or nothing (a lowercase domain
   * of letters, digits and hyphens, a lowercase code of letters); `null` when it does not start that way.
   */
  parse: (error: string) => CheckJobAnswerRefusal | null
  /** The shared code of a declared refusal: `check-job:busy` and `test-stack:busy` are both `busy`. */
  codeOf: (error: CheckJobError | TestStackError) => string
}

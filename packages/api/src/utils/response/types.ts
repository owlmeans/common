import type { AbstractResponse } from '@owlmeans/entrypoint'
import type { AxiosResponse } from 'axios'
import type { ApiClientError } from '../../errors.js'

/** Turns an axios answer into the entrypoint reply: a resolved value or a typed failure. */
export interface ResponseUtils {
  /** Resolves `reply` with a 2xx answer's value, or rejects it with the failure of any other status. */
  processResponse: (response: AxiosResponse, reply: AbstractResponse<any>) => void
  /**
   * The body of a route whose answer is declared binary, as axios's `transformResponse`: a 2xx answer's bytes as a
   * `Uint8Array`, a failure's read as JSON or text — what every other route's failure is read from.
   */
  answerOfBytes: (data: unknown, headers: unknown, status?: number) => unknown
  /**
   * The typed error of a bare status: `ServerCrashedError` (500), `ServerAuthError` (401),
   * `ApiClientError('forbidden[:<id>]')` (403), `ApiUnavailableError` for a 408/502/503/504 with no
   * incident id, `ApiStatusError` (`api:client:status:<n>[:<id>]`) for every other one.
   */
  statusError: (status: number, incidentId?: string) => ApiClientError
  /** One response header, from an `AxiosHeaders` instance or a plain header object alike. */
  headerOf: (headers: unknown, name: string) => string | undefined
  /**
   * The answer is the application's own: it carries an `X-Incident-ID`, a marshaled `ResilientError`
   * or a bare incident id — what an `@owlmeans/server-api` boundary sends with every failure. An
   * answer without any of them came from the infrastructure in front of the application.
   */
  isAppAnswer: (response: AxiosResponse) => boolean
}

import type { ConnectProjectStatus, ConnectRequestView } from '@owlmeans/viable-common'

/**
 * What a request became: the platform's triage of it (`view`), or — on a platform older than the
 * request route — the released open-ended change's project status (`status`, `view` null).
 */
export interface RequestOutcome {
  view: ConnectRequestView | null
  status?: ConnectProjectStatus
}

/**
 * A person's request in words, bound to ONE `ConnectorApi` (`requestToolOf(api)`): asked of the route that
 * also reads the request's links, "search online" requests and npm packages
 * (`connect.project.requestWithMaterials`, no batch) first, then of the triaging route
 * (`connect.project.request`), then of the released `connect.project.modify` — each next one with the same
 * prompt when the platform does not have a route (a 404 that names no incident); the API remembers it and
 * asks the route it has directly from then on. Any other refusal is thrown as it came.
 */
export interface RequestTool {
  ask: (projectId: string, prompt: string) => Promise<RequestOutcome>
  /** Whether the platform triages requests: `true` once a triaging route answered, `false` once both were missing, `null` before. */
  supported: () => boolean | null
  /** Whether the platform reads a request's references and files: `true` once that route answered, `false` once it was missing, `null` before. */
  withMaterials: () => boolean | null
}

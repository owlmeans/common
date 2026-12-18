import type { ConnectClient, ConnectLlm } from '@owlmeans/viable-common'

/**
 * What a connector's context is built from. The context also puts its process's log on stderr (`cfg.log.stream`): a
 * stdio MCP server's stdout is its protocol channel.
 */
export interface SdkContextOptions {
  apiUrl: string
  /**
   * A fixed token, or a thunk resolved on every request. The thunk form is what lets a
   * credential holder (`@owlmeans/cli-auth`) hand the carrier guard something that changes
   * across the process's lifetime — empty before a sign-in completes, a real token after — with
   * no reconfiguration in between.
   */
  token: string | (() => string | Promise<string>)
  /** The service alias the API is registered under. One deployment, one alias. */
  service?: string
  /** The planning client's HTTP deadline. `TOOL_DEADLINE_MS` when absent. */
  timeout?: number
  /**
   * Who performs the platform's model calls for this connector. `ConnectLlm.Local` (the delegated
   * mode) names every write with `x-viable-call` and collects an early `{ pending }` answer through
   * `connect.call.collect`, so a write that waits on its own parent's model call is never bounded by
   * one HTTP request. Absent or `cloud`, calls go out untouched.
   */
  llm?: ConnectLlm
  /**
   * The edition this context names in `x-viable-client` on EVERY request — connector routes and
   * planning alike, in every mode. A host built on the SDK names itself (`viable-mcp/<version>`);
   * absent, the context says `sdk`.
   */
  client?: ConnectClient
  /** Called when the platform rejects a request that presented this token — a credential holder
   * wires this to forgetting a dead token (and signing in again) or reporting the problem. */
  onRejected?: () => void | Promise<void>
}

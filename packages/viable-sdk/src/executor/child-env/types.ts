/** A value of `undefined` removes the variable. */
export type ChildEnvExtra = Record<string, string | undefined>

/**
 * The environment of every process the local executor starts out of a tree — the test commands', the boot
 * check's, a local run's and the shell commands': composed from an allow-list of the host's variables, never
 * inherited whole. A developer's shell or the library host holds the LLM proxy's
 * secret, registry passwords and provider keys; a generated application, its tests and the model they
 * talk to see none of them.
 */
export interface ChildEnvHelper {
  /**
   * The allow-listed variables of `parent` (default `process.env`): `TEST_CHILD_ENV_KEYS` by name and
   * `TEST_CHILD_ENV_PREFIXES` by prefix, minus every name `TEST_CHILD_ENV_DENIED` matches; the outbound proxy
   * (`CHILD_ENV_PROXY_KEYS`, each with any user and password cut out of its value, dropped when the rest reads
   * as no host) and its bypass list (`CHILD_ENV_NO_PROXY_KEYS`, as set) — then `extra` over them, as given (the
   * caller's own values pass whatever their names).
   */
  compose: (extra?: ChildEnvExtra, parent?: NodeJS.ProcessEnv) => Record<string, string>
  /**
   * The environment of a shell command run in the tree — an install, a type check, a target script:
   * {@link ChildEnvHelper.compose}'s allow-list plus the package registry's location (`CHILD_ENV_REGISTRY_KEYS`,
   * each only while its value is an http(s) URL carrying no user or password), then `extra` over them.
   */
  composeCommand: (extra?: ChildEnvExtra, parent?: NodeJS.ProcessEnv) => Record<string, string>
}

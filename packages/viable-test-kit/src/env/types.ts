import type { TestEnv, TestLevel, TestStackApp } from '@owlmeans/viable-common'

/**
 * The environment a test process of one level received, read by the `TEST_ENV_TABLE` names. Every
 * value the process carries is read whatever the level; `missing` names the ones the table gives
 * this level and the process lacks — a module that needs one refuses naming the variable.
 */
export interface TestKitEnv {
  level: TestLevel
  /** `VIABLE_MODEL_URL`: the model endpoint — the scripted fake, or a per-run relay. */
  modelUrl?: string
  /** `VIABLE_MODEL_KEY`: the per-run token of {@link TestKitEnv.modelUrl}. */
  modelKey?: string
  /** `VIABLE_TEST_APPS`: the test stack's apps; `[]` when unset. */
  apps: TestStackApp[]
  /** `VIABLE_TEST_PROBE_TICKET`: the probe ticket's path. */
  probeTicket?: string
  /** `VIABLE_TEST_IDENTITIES`: the personas' sign-in identities file. */
  identities?: string
  /** `VIABLE_TEST_DB_SCHEMA`: the level's scratch schema. */
  dbSchema?: string
  /** `VIABLE_TEST_ARTIFACTS`: where a failing test leaves its artifacts. */
  artifacts?: string
  /** `VIABLE_CHROMIUM_ARGS`, split on whitespace; `[]` when unset. */
  chromiumArgs: string[]
  /** The variables the table gives this level that the process does not carry. */
  missing: TestEnv[]
}

/** Where variables are read from — `process.env` by default. */
export interface TestEnvSource {
  [name: string]: string | undefined
}

/** Reads the test environment of a level. */
export interface TestEnvHelper {
  /** The environment of `level`, read from `source` (`process.env` by default). */
  read: (level: TestLevel, source?: TestEnvSource) => TestKitEnv
  /**
   * The apps of a `VIABLE_TEST_APPS` value: a JSON array of `{ name, webUrl, apiUrl }`, or a test
   * stack (`{ apps: [...] }`). `[]` for an empty value. Throws `TestKitMisconfigured` for anything else.
   */
  apps: (raw?: string | null) => TestStackApp[]
  /**
   * One app of a stack: the named one, else the stack's FIRST — the app the run is about, which the
   * stack lists first (`main` when a run names none). Throws `TestKitMisconfigured` when the stack has no
   * apps or not the named one.
   */
  app: (apps: readonly TestStackApp[], name?: string | null) => TestStackApp
  /** The flags of a `VIABLE_CHROMIUM_ARGS` value, split on whitespace. */
  args: (raw?: string | null) => string[]
}

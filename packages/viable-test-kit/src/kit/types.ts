import type { Page } from 'playwright'
import type { EntrypointTree } from '@owlmeans/entrypoint'
import type { TestLevel } from '@owlmeans/viable-common'
import type { TestApiKit } from '../api/types.js'
import type { TestBotKit } from '../bot/types.js'
import type { TestBrowserKit, TestBrowserSession, TestSignInOptions } from '../browser/types.js'
import type { TestCriteriaHelper } from '../criteria/types.js'
import type { TestDataKit, TestDataOptions, TestResetResult } from '../data/types.js'
import type { TestKitEnv } from '../env/types.js'
import type { TestJobsKit, TestJobsOptions } from '../jobs/types.js'
import type { FakeModel } from '../model/types.js'
import type { PersonaSource, TestPersona } from '../personas/types.js'
import type { ProbeIdentity } from '../probe/types.js'

export interface TestKitOptions {
  /** The level; `unit` when absent. */
  level?: TestLevel
  /** The environment; read from `process.env` for the level when absent. */
  env?: TestKitEnv
  /**
   * The model handle; when absent, a handle through the control API of the fake at
   * `VIABLE_MODEL_URL` (a loopback one), else a relay handle that refuses scripting.
   */
  model?: FakeModel
  /** The project's protocol trees, bound in every api client. */
  protocols?: EntrypointTree | readonly EntrypointTree[]
  /** The personas, or what they are derived from; the legacy app map's when absent. */
  personas?: readonly TestPersona[] | PersonaSource
  /** The scratch-schema options (seed hooks included). */
  data?: TestDataOptions
  /** The jobs part's options (the project's queue registry included); the broker read from the environment. */
  jobs?: TestJobsOptions
}

/** Everything a target's tests use, read from the level's environment. */
export interface TestKit {
  readonly level: TestLevel
  readonly env: TestKitEnv
  /** The scripted fake model (or the relay handle in proxied mode). */
  readonly model: FakeModel
  /** The probe identity of `VIABLE_TEST_PROBE_TICKET`; null when the level has none. */
  readonly probe: ProbeIdentity | null
  readonly api: TestApiKit
  readonly data: TestDataKit
  /** A named job of the project's registry, run on the stack's own worker (`jobs.use(queues)` first). */
  readonly jobs: TestJobsKit
  readonly browser: TestBrowserKit
  readonly bot: TestBotKit
  readonly criteria: TestCriteriaHelper
  /** The current personas. */
  personas: () => TestPersona[]
  /** Replace the personas — given, or derived from a source. Returns them. */
  usePersonas: (personas: readonly TestPersona[] | PersonaSource) => TestPersona[]
  /** The persona with `key`; throws `TestKitMisconfigured` naming the keys there are. */
  persona: (key: string) => TestPersona
  /** `data.reset()`: empty the scratch schema and re-seed it. */
  reset: () => Promise<TestResetResult>
  /** `browser.signIn(...)`. */
  signIn: (page: Page | TestBrowserSession, persona: string | TestPersona, opts?: TestSignInOptions) => Promise<void>
  /** Close the database and broker connections and the browser; the model belongs to whoever started it. */
  close: () => Promise<void>
}

/** The kit of this test process — the one a preload seated, else one read from the environment. */
export interface TestKitRegistry {
  /** The seated kit; a unit-level kit read from the environment is seated on first use when none is. */
  current: () => TestKit
  /** Seat a kit for the process. */
  seat: (kit: TestKit) => TestKit
  /** Whether a kit is seated. */
  seated: () => boolean
}

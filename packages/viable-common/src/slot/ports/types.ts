/** A port that grows with an app's index: `base + step × index` (main is index 0). */
export interface TargetPortSeries {
  base: number
  step: number
}

/**
 * The ports of the hermetic test stack (C4): a second api and worker per app and a web beside the
 * serving processes, the scripted fake model and the IAM mock. Never routed publicly.
 */
export interface TargetTestPorts {
  /** Each app's test api. */
  api: TargetPortSeries
  /** The test stack's worker. */
  worker: number
  /** Each app's test web. */
  web: TargetPortSeries
  /** The scripted fake model the test processes reach through `VIABLE_MODEL_URL`. */
  model: number
  /** The IAM mock a test stack signs its personas in at. */
  iam: number
}

/**
 * Every port one target run binds, shifted by one offset.
 *
 * Offset 0 is exactly today's constants (`TARGET_API_PORT`, `TARGET_WEB_PORT`, `TARGET_WORKER_PORT`,
 * `TARGET_BOOTCHECK_PORT`, `TARGET_PRODUCTION_WEB_PORT` and the per-app series of the app map). A run
 * of the isolated library host claims a block (`k × TARGET_PORT_BLOCK`) and keeps it across resumes,
 * because the IAM issuer and the redirect URIs are composed from these ports. Plain data: it is
 * written into a lock file and read back.
 */
export interface TargetPortPlan {
  /** What every port is shifted by — `0` is today's ports. */
  offset: number
  /** main's api. */
  api: number
  /** The preview web server. */
  web: number
  /** The stock worker. */
  worker: number
  /** The isolated boot check's api. */
  bootCheck: number
  /** main's production static server. */
  productionWeb: number
  /** Each app's api: `apiPort(app)` of the app map, shifted. */
  appApi: TargetPortSeries
  /** Each app's preview web. */
  appWeb: TargetPortSeries
  /** Each app's production web. */
  appProductionWeb: TargetPortSeries
  test: TargetTestPorts
}

/** One app's ports under a plan. */
export interface TargetAppPorts {
  api: number
  web: number
  productionWeb: number
  testApi: number
  testWeb: number
}

/** What a plan's app ports are computed for — an app's index in the project's map. */
export interface TargetPortTarget {
  index: number
}

/** The port plan of a target run: today's ports at offset 0, a block of them anywhere else. */
export interface TargetPortsHelper {
  /**
   * Every port shifted by `offset` (default `0`, today's ports exactly).
   *
   * Throws a `RangeError` when `offset` is not a non-negative integer or a port of the plan would pass
   * `TARGET_PORT_MAX`.
   */
  plan: (offset?: number) => TargetPortPlan
  /** The offset of block `block`: `block × TARGET_PORT_BLOCK`. Throws a `RangeError` for a negative or fractional block. */
  blockOffset: (block: number) => number
  /** One app's ports under `plan`. */
  appPorts: (plan: TargetPortPlan, target: TargetPortTarget) => TargetAppPorts
  /**
   * Every port `plan` binds for the apps of index `0..maxIndex` (default `TARGET_APP_MAX_INDEX`),
   * the production ones excluded, sorted and unique — what a lock file claims and a collision check
   * compares.
   */
  portsOf: (plan: TargetPortPlan, maxIndex?: number) => number[]
}

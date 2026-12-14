/** What one query answered. */
export interface TestQueryResult {
  rows: Record<string, unknown>[]
  rowCount: number
}

/** What a seed hook is handed: the scratch schema and a query running inside it (`search_path`). */
export interface TestSeedContext {
  schema: string
  query: (sql: string, params?: readonly unknown[]) => Promise<TestQueryResult>
}

/** Re-creates a level's base data after a reset — the test author's `tests/kit/seed.ts`. */
export interface TestSeedHook {
  (ctx: TestSeedContext): Promise<void> | void
}

export interface TestDataOptions {
  /** The database; `DATABASE_URL` when absent. */
  url?: string
  /** The scratch schema; `VIABLE_TEST_DB_SCHEMA` when absent. It must start with `test_`. */
  schema?: string
  /** Tables a reset leaves alone, beside the migrations table and the auth tables (`TEST_AUTH_TABLES`). */
  keep?: readonly string[]
  /** Seed hooks run after every reset, in order. */
  seed?: readonly TestSeedHook[]
}

export interface TestResetResult {
  schema: string
  /** The tables emptied. */
  truncated: string[]
  /** How many seed hooks ran. */
  seeded: number
}

/** The scratch schema of a test level: emptied and re-seeded between tests. */
export interface TestDataKit {
  /** Add a seed hook, run after every reset. */
  seed: (hook: TestSeedHook) => void
  /**
   * Empty every table of the scratch schema (identities restarted; the migrations table, the auth
   * session and cache tables and `keep` left alone), then run the seed hooks. Refuses a schema that does
   * not start with `test_`.
   */
  reset: () => Promise<TestResetResult>
  /** The tables of the scratch schema. */
  tables: () => Promise<string[]>
  /** One query inside the scratch schema. */
  query: (sql: string, params?: readonly unknown[]) => Promise<TestQueryResult>
  /** Close the connections; idempotent. */
  close: () => Promise<void>
}

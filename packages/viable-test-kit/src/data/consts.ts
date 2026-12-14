/** Every scratch schema a reset may empty starts so (`test_<level>`). */
export const TEST_SCHEMA_PREFIX = 'test_'

/** The variable the database address is read from, as the target's backend reads it. */
export const TEST_DATABASE_URL_ENV = 'DATABASE_URL'

/** The migrations ledger a reset never empties (`@owlmeans/postgres-resource`'s `DEF_MIGRATIONS_TABLE`). */
export const TEST_MIGRATIONS_TABLE = '_owlmeans_migrations'

/**
 * The auth tables of a generated application a reset never empties: its session registry and its auth cache
 * (the template's `lib/auth-session.ts` and `lib/auth-cache.ts`). They hold the running api's own sign-in
 * state, created once at first use — emptied under a live stack, a signed-in page loses its session mid-test.
 */
export const TEST_AUTH_TABLES: readonly string[] = Object.freeze(['owl_auth_session', 'owl_auth_cache'])

/** How many connections the kit opens at most. */
export const TEST_DATA_POOL_SIZE = 2

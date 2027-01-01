/** The ways the resource layer names a refusal of the database or of a migration over it (`@owlmeans/postgres-resource`). */
export const DATABASE_REFUSED = /\bresource:(?:postgres:(?:sync|constraint)|migration-(?:failed|conflict))\b/

/** A test copy's schema: its prefix and a plain identifier. */
export const TEST_SCHEMA_NAME = /^test_[a-z0-9_]+$/

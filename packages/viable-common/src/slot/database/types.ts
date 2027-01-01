/** What the schemas of a development workload are, and when the database itself is why an application does not start. */
export interface SlotDatabaseHelper {
  /** The schema a test copy of this level keeps its data in. */
  testSchemaOf: (level: string) => string
  /** Whether the schema is a test copy's: nothing in it is anybody's, so it may be dropped at any time. */
  isTest: (schema: string) => boolean
  /** Whether an agent may repair or empty it: the preview's own data or a test copy's, never the platform's own. */
  repairable: (schema: string) => boolean
  /**
   * Whether a start failed on what the database holds or on a migration over it — a row a new constraint refuses, a column
   * that cannot be changed, a migration that threw or was edited after it ran. A database nobody reached is none of these.
   */
  refusedBy: (reason: string) => boolean
}

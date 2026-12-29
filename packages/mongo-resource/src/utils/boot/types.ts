/** How a boot gets along with the other processes that prepare the same collection at that moment. */
export interface MongoBootUtils {
  /**
   * Runs a change of a collection, and runs it again while another process builds an index on it: the server refuses to
   * replace a validator or to drop an index until that build is over. Bounded like the wait for another's migration.
   */
  whenFree: <T>(change: () => Promise<T>) => Promise<T>
  /** The collection a creation met was made by another process an instant before. */
  isPresent: (error: unknown) => boolean
}

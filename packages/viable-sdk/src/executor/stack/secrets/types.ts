/**
 * Keeps the secrets of a test stack inside it: what its servers print is read by an agent and stored with a card, while
 * their environment holds the project's own keys, its database and its queue store.
 */
export interface StackSecretUtils {
  /**
   * The values of a server's environment that may not leave: those a variable's name calls secret (a key, a token, a
   * password, a connection string), those that read as one under any name, and those of the variables `named`, whatever
   * they look like — an owner names a variable freely, and only its host knows which ones are the owner's. A connection
   * string gives its password too, a value of several lines each of its lines.
   */
  of: (env: Readonly<Record<string, string>>, named?: readonly string[]) => string[]
  /** What takes `secrets` out of a text. Built once for a reading: the search is made of every one of them. */
  scrubOf: (secrets: readonly string[]) => StackSecretScrub
}

/**
 * The text without any of the secrets it was built with — also as JSON writes them, and one a logger cut short —,
 * without bearer tokens and provider keys.
 */
export interface StackSecretScrub {
  (text: string): string
}

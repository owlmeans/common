/** One holder at a time per key; the others wait in the order they came. */
export interface TurnsHelper {
  take: <T>(key: string, run: () => Promise<T>) => Promise<T>
}

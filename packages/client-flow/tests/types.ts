export interface TestContextOptions {
  /** The application's base (`/admin`) — none: the application at the root. */
  base?: string
  /** The storage the flow state lives in; contexts naming one key share it, as one origin's apps do. */
  store?: string
}

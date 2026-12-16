export interface IdentitySessionChanges<S> {
  fence: (selector: S, operationId: string) => Promise<void>
  refresh: (selector: S, operationId: string) => Promise<number>
  revoke: (selector: S, operationId: string) => Promise<number>
}

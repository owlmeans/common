import type { IdentitySessionChanges } from './changes/types.js'

/** Leave the fence pending if either the durable write or the completion fails. */
export const withSessionChange = async <S, T>(
  changes: IdentitySessionChanges<S> | undefined, selector: S, completion: 'refresh' | 'revoke', write: () => Promise<T>,
): Promise<T> => {
  if (!changes) return write()
  const operationId = crypto.randomUUID()
  await changes.fence(selector, operationId)
  const result = await write()
  await changes[completion](selector, operationId)
  return result
}

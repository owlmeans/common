import type { RedisClient } from './types.js'
import { STREAM_START } from './consts.local.js'

/**
 * The position of a stream's last entry now — before the first one while it holds none.
 *
 * A reader that starts here gets every entry written from this moment on. Started at `$` it gets
 * those written while a read is waiting: `$` is resolved by each read anew, so an entry that lands
 * before the first read, or between two reads that brought nothing, is never delivered.
 */
export const streamEndOf = async (client: Pick<RedisClient, 'xrevrange'>, key: string): Promise<string> => {
  const [last] = await client.xrevrange(key, '+', '-', 'COUNT', 1)

  return last?.[0] ?? STREAM_START
}

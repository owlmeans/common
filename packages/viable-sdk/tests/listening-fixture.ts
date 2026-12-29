import { createServer } from 'node:net'
import type { AddressInfo } from 'node:net'

/** Somebody listening, which is all a boot check asks of a database before it starts the server. */
export interface ListeningFixture {
  port: () => number
  open: () => Promise<void>
  close: () => void
}

export const makeListeningFixture = (): ListeningFixture => {
  const server = createServer(socket => socket.destroy())

  return {
    port: () => (server.address() as AddressInfo).port,
    open: async () => await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve)),
    close: () => { server.close() },
  }
}

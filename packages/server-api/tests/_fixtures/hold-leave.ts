import { holdApiPort } from '../../src/hold.js'
import type { ServerConfig } from '@owlmeans/server-context'

/**
 * A process whose only server is its hold, the way a queue worker's is: started by `hold-leave.spec.ts`, which sends
 * it SIGTERM and reads what it printed. Arguments: the port, then `leave` | `throws` | `none`.
 */
const port = Number(process.argv[2])
const mode = process.argv[3]
const cfg = { service: 'worker', services: { worker: { service: 'worker', port } } } as unknown as ServerConfig

// What a queue library does on the signal: it stops consuming and leaves the exit to the application.
process.on('SIGTERM', () => { console.log('library:stopped-consuming') })

await holdApiPort(cfg, {
  okPath: '/healtz',
  ...(mode === 'none' ? {} : {
    leave: async () => {
      await new Promise(resolve => setTimeout(resolve, 50))
      console.log('leave:ran')
      if (mode === 'throws') throw new Error('queue already closed')
    },
  }),
})
console.log('holding')

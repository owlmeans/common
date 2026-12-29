import { spawn } from 'node:child_process'
import { createInterface } from 'node:readline'

import { PROBE_CPU_SECONDS, PROBE_PROGRAM, PROBE_START_MS } from './consts.local.js'
import type { PatternProbe, ProbeProcess } from './types.local.js'

export const createPatternProbe = (): PatternProbe => {
  let running: ProbeProcess | null = null

  const start = (): ProbeProcess => {
    const program = [process.execPath, '-e', PROBE_PROGRAM]
    const [command, ...args] = process.platform === 'win32'
      ? program
      : ['/bin/sh', '-c', 'ulimit -t "$0" && exec "$@"', String(PROBE_CPU_SECONDS), ...program]
    // Nothing of the host's environment and no project's folder: Bun reads settings and `.env` from where it starts.
    const child = spawn(command, args, { cwd: '/', env: {}, stdio: ['pipe', 'pipe', 'ignore'] })
    const said: string[] = []
    let ended = false
    let wake = (): void => undefined
    createInterface({ input: child.stdout }).on('line', line => { said.push(line); wake() })
    child.on('error', () => { ended = true; wake() })
    child.on('close', () => { ended = true; wake() })
    // A question written to a process that is gone: `close` says so.
    child.stdin.on('error', () => undefined)

    return {
      ask: line => { child.stdin.write(`${line}\n`) },
      answer: async ms => {
        if (said.length === 0 && !ended) {
          await new Promise<void>(resolve => {
            const timer = setTimeout(resolve, ms)
            wake = () => { clearTimeout(timer); resolve() }
          })
        }

        return said.shift() ?? null
      },
      kill: () => { child.kill('SIGKILL') },
    }
  }

  const close = (): void => {
    running?.kill()
    running = null
  }

  const ask: PatternProbe['ask'] = async (question, ms) => {
    if (running == null) {
      running = start()
      if (await running.answer(PROBE_START_MS) == null) {
        close()
        throw new Error('The process that runs a search\'s regular expression did not start')
      }
    }
    running.ask(JSON.stringify(question))
    const answer = await running.answer(ms)
    const matched = answer == null ? null : JSON.parse(answer) as number[] | null
    if (answer == null) close()

    return matched
  }

  return { ask, close }
}

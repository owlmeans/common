import { logger, redactHelper } from '@owlmeans/log'

import { EXECUTOR_LOG_SCOPE } from './log/consts.local.js'
import type { ExecutorLog, ExecutorLogLine } from './log/types.local.js'

/**
 * The executor's log over the host's line callback, or — none given — over `@owlmeans/log` on stderr, whatever stream
 * the process writes to: the executor runs inside a stdio MCP server, where one line on stdout breaks the protocol.
 */
export const makeExecutorLog = (line?: ExecutorLogLine): ExecutorLog => {
  if (line == null) {
    const log = logger(EXECUTOR_LOG_SCOPE, undefined, { stream: 'stderr' })

    return {
      debug: (message, fields) => { log.debug(message, fields) },
      info: (message, fields) => { log.info(message, fields) },
      warn: (message, fields) => { log.warn(message, fields) },
    }
  }

  /**
   * `message name=value …` — the line a host's callback has always received: an error by its redacted message, any
   * other value redacted under its own name (a secret-named field loses its value) and clipped.
   */
  const render = (message: string, fields: Record<string, unknown> = {}): string => {
    const parts = [message]
    for (const [name, value] of Object.entries(fields)) {
      if (value === undefined) continue
      const safe = value instanceof Error
        ? redactHelper.messageOf(value)
        : (redactHelper.redact({ [name]: value }) as Record<string, unknown>)[name]
      parts.push(`${name}=${typeof safe === 'string' ? safe : JSON.stringify(safe)}`)
    }

    return parts.join(' ')
  }

  return {
    debug: (message, fields) => { line(render(message, fields)) },
    info: (message, fields) => { line(render(message, fields)) },
    warn: (message, fields) => { line(render(message, fields)) },
  }
}

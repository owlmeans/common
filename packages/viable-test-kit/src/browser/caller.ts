import { dirname, isAbsolute, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { CallerHelper } from './types.local.js'

export const createCallerHelper = (): CallerHelper => {
  const kit = resolve(dirname(fileURLToPath(import.meta.url)), '..')

  const file: CallerHelper['file'] = () => {
    const frames = (new Error().stack ?? '').split('\n').slice(1)
    for (const frame of frames) {
      const match = /((?:file:\/\/)?\/[^():\s]+?\.[cm]?[jt]sx?):\d+(?::\d+)?\)?\s*$/.exec(frame)
      if (match == null) continue
      const path = match[1]!.startsWith('file://') ? fileURLToPath(match[1]!) : match[1]!
      if (path.startsWith(`${kit}/`)) continue
      const rel = relative(process.cwd(), path)

      return rel.startsWith('..') || isAbsolute(rel) ? path : rel
    }

    return undefined
  }

  return { file }
}

export const callerHelper = createCallerHelper()

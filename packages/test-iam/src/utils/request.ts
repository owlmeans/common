import { BEARER } from '../consts.local.js'
import type { RequestUtils } from './request/types.js'

export const createRequestUtils = (): RequestUtils => {
  const cookieOf: RequestUtils['cookieOf'] = (headers, name) => {
    for (const part of (headers.cookie ?? '').split(';')) {
      const index = part.indexOf('=')
      if (index > 0 && part.slice(0, index).trim() === name) {
        try {
          return decodeURIComponent(part.slice(index + 1).trim())
        } catch {
          return part.slice(index + 1).trim()
        }
      }
    }

    return undefined
  }

  const bearerOf: RequestUtils['bearerOf'] = headers => {
    const header = headers.authorization

    return typeof header === 'string' ? BEARER.exec(header.trim())?.[1] : undefined
  }

  const queryOf: RequestUtils['queryOf'] = url => {
    const index = url?.indexOf('?') ?? -1

    return new URLSearchParams(index < 0 ? '' : url!.slice(index + 1))
  }

  return { cookieOf, bearerOf, queryOf }
}

export const requestUtils = createRequestUtils()

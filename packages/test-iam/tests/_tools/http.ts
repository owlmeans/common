import type { FollowResult, HttpAgent } from './types.js'

/**
 * A browser stand-in for loopback HTTP: one cookie jar by cookie name (the mock's cookies have
 * distinct names, and every request of a spec goes to the same host), redirects returned, never
 * followed, so each hop can be inspected.
 */
export const makeHttpAgent = (): HttpAgent => {
  const jar = new Map<string, string>()

  const remember = (response: Response): void => {
    response.headers.getSetCookie().forEach(line => {
      const [pair, ...attributes] = line.split(';')
      const index = pair.indexOf('=')
      const name = pair.slice(0, index).trim()
      const value = pair.slice(index + 1).trim()
      const expired = attributes.some(attribute => {
        const [key, raw] = attribute.split('=')
        return key.trim().toLowerCase() === 'expires' && new Date(raw).getTime() <= Date.now()
      })
      if (expired || value === '') {
        jar.delete(name)
      } else {
        jar.set(name, value)
      }
    })
  }

  const headers = (): Record<string, string> => jar.size > 0
    ? { cookie: [...jar].map(([name, value]) => `${name}=${value}`).join('; ') }
    : {}

  const get: HttpAgent['get'] = async url => {
    const response = await fetch(url, { redirect: 'manual', headers: headers() })
    remember(response)

    return response
  }

  const post: HttpAgent['post'] = async (url, form) => {
    const response = await fetch(url, {
      method: 'POST', redirect: 'manual', body: new URLSearchParams(form),
      headers: { ...headers(), 'content-type': 'application/x-www-form-urlencoded' },
    })
    remember(response)

    return response
  }

  const follow: HttpAgent['follow'] = async (start, stopAt) => {
    let url = start
    for (let hop = 0; hop < 12; hop++) {
      if (url.startsWith(stopAt)) {
        return { callback: new URL(url), url }
      }
      const response = await get(url)
      const location = response.headers.get('location')
      if (response.status >= 300 && response.status < 400 && location != null) {
        url = new URL(location, url).toString()
        continue
      }

      return { response, body: await response.text(), url } satisfies FollowResult
    }
    throw new Error(`too many redirects from ${start}`)
  }

  return {
    get, post, follow,
    cookie: name => jar.get(name),
    setCookie: (name, value) => { jar.set(name, value) },
  }
}

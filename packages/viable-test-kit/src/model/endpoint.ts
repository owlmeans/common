import { TestEnv } from '@owlmeans/viable-common'
import { LOOPBACK_HOSTS } from '../kit/consts.local.js'
import type { ModelEndpointHelper } from './types.local.js'

export const createModelEndpointHelper = (): ModelEndpointHelper => {
  const classify: ModelEndpointHelper['classify'] = url => {
    if (url == null) return { kind: 'unset' }
    let parsed: URL
    try {
      parsed = new URL(url)
    } catch {
      return { kind: 'relay', url, reason: `${TestEnv.ModelUrl} is not a URL` }
    }

    return LOOPBACK_HOSTS.includes(parsed.hostname)
      ? { kind: 'loopback', url, parsed }
      : { kind: 'relay', url, reason: 'the model endpoint is a relay (proxied mode)' }
  }

  return { classify }
}

export const modelEndpointHelper = createModelEndpointHelper()

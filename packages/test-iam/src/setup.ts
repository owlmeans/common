import {
  IAM_MOCK_CALLBACK_PATH, IAM_MOCK_OWNER_PERSONA, IAM_MOCK_PERSONA_EMAIL_DOMAIN, IAM_MOCK_TENANCY_ENV,
} from './consts.js'
import type { IamMockPersona } from './types.js'
import type { IamMockSetupHelper, IamMockTenancy } from './setup/types.js'

export const createIamMockSetupHelper = (): IamMockSetupHelper => {
  /** The flags that are on, in the platform's order. */
  const flagsOf = (tenancy?: IamMockTenancy | null): Array<keyof IamMockTenancy> =>
    (['users', 'operators'] as const).filter(flag => tenancy?.[flag] === true)

  const personasOf: IamMockSetupHelper['personasOf'] = (sources, opts) => {
    const owners = opts.owners ?? [IAM_MOCK_OWNER_PERSONA]
    const domain = opts.emailDomain ?? IAM_MOCK_PERSONA_EMAIL_DOMAIN

    return sources.filter(source => source.signedIn !== false).map(source => ({
      id: source.key,
      label: source.label,
      email: source.email ?? `${source.key}@${domain}`,
      ...(source.name != null ? { name: source.name } : {}),
      organization: source.organization == null ? opts.entity : opts.organizations?.[source.organization] ?? source.organization,
      owner: owners.includes(source.key),
      permissions: [...source.permissions ?? []],
      ...(source.app != null ? { app: source.app } : {}),
    } satisfies IamMockPersona))
  }

  const redirectUrisOf: IamMockSetupHelper['redirectUrisOf'] = (webs, mounts = [], callbackPath = IAM_MOCK_CALLBACK_PATH) => {
    const callback = `/${callbackPath.replace(/^\/+/, '')}`
    const paths = ['', ...mounts.map(mount => mount.replace(/^\/+|\/+$/g, '')).filter(mount => mount !== '').map(mount => `/${mount}`)]

    return [...new Set(webs.flatMap(web => {
      const origin = web.replace(/\/+$/, '')

      return paths.flatMap(path => [`${origin}${path}`, `${origin}${path}${callback}`])
    }))]
  }

  const clientConfigOf: IamMockSetupHelper['clientConfigOf'] = tenancy => {
    const flags = flagsOf(tenancy)

    return flags.length > 0 ? Object.fromEntries(flags.map(flag => [flag, true])) : undefined
  }

  const tenancyEnvOf: IamMockSetupHelper['tenancyEnvOf'] = tenancy => {
    const flags = flagsOf(tenancy)
    const env: Record<string, string> = {}
    if (flags.length > 0) {
      env[IAM_MOCK_TENANCY_ENV] = flags.join(',')
    }

    return env
  }

  return { personasOf, redirectUrisOf, clientConfigOf, tenancyEnvOf }
}

export const iamMockSetupHelper = createIamMockSetupHelper()

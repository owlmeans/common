import { GLIBC_BUILD, LINUX_BUILD, MUSL_BUILD, PLATFORM_BUILD, SERVER_BUILD } from './platforms/consts.local.js'
import type { PackagePlatformHelper } from './platforms/types.js'

export const createPackagePlatformHelper = (): PackagePlatformHelper => {
  const boundBuild: PackagePlatformHelper['boundBuild'] = names => {
    const linux = names.filter(name => LINUX_BUILD.test(name))
    const named = linux.filter(name => GLIBC_BUILD.test(name))
    // A family with a musl build beside a plain Linux one: the plain one is the glibc build.
    const bound = named.length > 0 ? named : linux.some(name => MUSL_BUILD.test(name)) ? linux.filter(name => !MUSL_BUILD.test(name)) : []

    return bound.find(name => SERVER_BUILD.test(name)) ?? bound[0] ?? null
  }

  const isBuild: PackagePlatformHelper['isBuild'] = name => PLATFORM_BUILD.test(name)

  const phraseOf: PackagePlatformHelper['phraseOf'] = (build, holder) =>
    `${holder != null ? `brings ${holder}, which ships` : 'ships'} a native binary per platform (${build}): a tree installed on a glibc image does not run on a musl one`

  return { boundBuild, isBuild, phraseOf }
}

export const packagePlatformHelper = createPackagePlatformHelper()

import type { PackageSemver, PackageVersionHelper } from './versions/types.js'

export const createPackageVersionHelper = (): PackageVersionHelper => {
  const pattern = /^v?(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/

  const parse: PackageVersionHelper['parse'] = version => {
    const match = pattern.exec(version.trim())
    if (match == null) {
      return null
    }

    return { major: Number(match[1]), minor: Number(match[2]), patch: Number(match[3]), prerelease: match[4]?.split('.') ?? [] }
  }

  const identifiers = (a: string[], b: string[]): number => {
    if (a.length === 0 || b.length === 0) {
      return a.length === b.length ? 0 : a.length === 0 ? 1 : -1
    }
    for (let i = 0; i < Math.max(a.length, b.length); i++) {
      if (a[i] == null) return -1
      if (b[i] == null) return 1
      const x = /^\d+$/.test(a[i]) ? Number(a[i]) : null
      const y = /^\d+$/.test(b[i]) ? Number(b[i]) : null
      if (x != null && y != null && x !== y) return x - y
      if (x != null && y == null) return -1
      if (x == null && y != null) return 1
      if (x == null && y == null && a[i] !== b[i]) return a[i] < b[i] ? -1 : 1
    }

    return 0
  }

  const order = (a: PackageSemver, b: PackageSemver): number =>
    a.major - b.major || a.minor - b.minor || a.patch - b.patch || identifiers(a.prerelease, b.prerelease)

  const compare: PackageVersionHelper['compare'] = (a, b) => {
    const x = parse(a)
    const y = parse(b)
    if (x == null || y == null) {
      return x == null && y == null ? a.localeCompare(b) : x == null ? -1 : 1
    }

    return order(x, y)
  }

  const prerelease: PackageVersionHelper['prerelease'] = version => {
    const parts = parse(version)
    return parts == null || parts.prerelease.length > 0
  }

  return { parse, compare, prerelease }
}

export const packageVersionHelper = createPackageVersionHelper()

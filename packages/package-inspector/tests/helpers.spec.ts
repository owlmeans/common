import { describe, expect, test } from 'bun:test'
import { createPackageHttp, packageLicenseHelper, packagePlatformHelper, packageVersionHelper, PackageSourceError } from '../src/index.js'

describe('@owlmeans/package-inspector — license and version helpers', () => {
  test('SPDX expressions: OR takes either side, AND needs both, WITH and unknown ids are refused', () => {
    const allows = packageLicenseHelper.allows
    expect(['MIT', 'mit', 'Apache-2.0', '(MIT OR GPL-3.0)', 'MIT AND ISC', '(BSD-3-Clause OR MIT) AND Apache-2.0', 'MPL-2.0+'].map(text => allows(text)))
      .toEqual([true, true, true, true, true, true, true])
    expect(['GPL-3.0-only', 'MIT AND GPL-3.0', 'Apache-2.0 WITH LLVM-exception', 'UNLICENSED', 'SEE LICENSE IN LICENSE.md', '', undefined, '(MIT', 'MIT OR'].map(text => allows(text)))
      .toEqual([false, false, false, false, false, false, false, false, false])
    expect(allows('GPL-3.0-only', ['GPL-3.0-only'])).toBe(true)
  })

  test('a build bound to one C library is told from the names of one package\'s optional dependencies', () => {
    const bound = packagePlatformHelper.boundBuild
    expect(bound(['x-darwin-arm64', 'x-linux-arm64-gnu', 'x-linux-x64-gnu', 'x-linux-x64-musl'])).toBe('x-linux-x64-gnu')
    expect(bound(['@s/x-linux-x64', '@s/x-linuxmusl-x64', '@s/x-win32-x64'])).toBe('@s/x-linux-x64')
    expect(bound(['x-linux-arm-gnueabihf'])).toBe('x-linux-arm-gnueabihf')
    expect([bound(['@x/linux-x64', '@x/linux-arm64', '@x/darwin-x64']), bound(['fsevents', 'gnu-tools']), bound([])]).toEqual([null, null, null])
    expect(['x-darwin-arm64', '@s/x-linuxmusl-x64', '@x/win32-x64', 'fsevents', 'windowed'].map(packagePlatformHelper.isBuild)).toEqual([true, true, true, false, false])
  })

  test('semantic versions order by precedence; prereleases and non-versions are never releases', () => {
    const sorted = ['1.0.0', '1.0.0-rc.1', '0.9.10', '1.0.0-alpha', '1.0.0-alpha.1', '10.0.0', '2.0.0'].sort(packageVersionHelper.compare)
    expect(sorted).toEqual(['0.9.10', '1.0.0-alpha', '1.0.0-alpha.1', '1.0.0-rc.1', '1.0.0', '2.0.0', '10.0.0'])
    expect(packageVersionHelper.parse('v1.2.3+build.5')).toEqual({ major: 1, minor: 2, patch: 3, prerelease: [] })
    expect(['1.2.3', '1.2.3-beta', 'latest', '1.2'].map(packageVersionHelper.prerelease)).toEqual([false, true, true, true])
  })
})

describe('@owlmeans/package-inspector — the shared source transport', () => {
  test('GET, POST and bytes over a real local server: 404 is null, a cap truncates, a failure names its cause', async () => {
    let throttled = false
    const server = Bun.serve({
      port: 0,
      fetch: async request => {
        const path = new URL(request.url).pathname
        if (path === '/echo') return Response.json({ method: request.method, body: request.method === 'POST' ? await request.json() : null })
        if (path === '/bytes') return new Response(new Uint8Array([1, 2, 3, 4]))
        if (path === '/throttled' && !throttled) {
          throttled = true
          return new Response('slow down', { status: 429, headers: { 'retry-after': '0' } })
        }
        if (path === '/throttled') return Response.json({ ok: true })
        if (path === '/broken') return new Response('nope', { status: 500 })
        return new Response('missing', { status: 404 })
      },
    })
    const base = `http://127.0.0.1:${server.port}`
    const http = createPackageHttp({ timeoutMs: 2_000, userAgent: 'spec', retries: 1, error: message => new PackageSourceError(message) })
    try {
      expect((await http.json(`${base}/echo`, 'x:echo', 1024))?.body).toEqual({ method: 'GET', body: null })
      expect((await http.json(`${base}/echo`, 'x:echo', 1024, { method: 'POST', body: { a: [1] } }))?.body).toEqual({ method: 'POST', body: { a: [1] } })
      expect([...(await http.bytes(`${base}/bytes`, 'x:bytes', 1024))?.body ?? []]).toEqual([1, 2, 3, 4])
      expect(await http.bytes(`${base}/bytes`, 'x:bytes', 2)).toEqual({ body: null, truncated: true })
      expect(await http.json(`${base}/nothing`, 'x:nothing', 1024)).toBeNull()
      expect((await http.json(`${base}/throttled`, 'x:throttled', 1024))?.body).toEqual({ ok: true })
      const error = await http.json(`${base}/broken`, 'x:broken', 1024).catch((e: unknown) => e)
      expect([error instanceof PackageSourceError, (error as Error).message]).toEqual([true, 'package-inspector:source:x:broken:500'])
    } finally {
      void server.stop(true)
    }
  })
})

import { createHash } from 'node:crypto'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { isAbsolute, join, relative, resolve } from 'node:path'
import type { TestArtifact } from '@owlmeans/viable-common'
import { TEST_ARTIFACTS_SIDECAR, TEST_ARTIFACTS_SIDECAR_VERSION } from './consts.js'
import type { TestArtifactsEntry, TestArtifactsSidecar } from './types.js'
import type { ArtifactWriter } from './types.local.js'

/** Writes failed cases' artifacts under `dir` and records each in `dir/artifacts.json`. */
export const makeArtifactWriter = (dir: string): ArtifactWriter => {
  const root = resolve(dir)
  let queue: Promise<void> = Promise.resolve()

  const slugOf = (name: string): string => {
    const words = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60).replace(/-+$/, '')

    return `${words === '' ? 'case' : words}-${createHash('sha1').update(name).digest('hex').slice(0, 8)}`
  }
  const shown = (path: string): string => {
    const rel = relative(process.cwd(), path)

    return rel.startsWith('..') || isAbsolute(rel) ? path : rel
  }

  const record = async (entries: TestArtifactsEntry[]): Promise<void> => {
    const path = join(root, TEST_ARTIFACTS_SIDECAR)
    let sidecar: TestArtifactsSidecar = { version: TEST_ARTIFACTS_SIDECAR_VERSION, artifacts: [] }
    try {
      const data = JSON.parse(await readFile(path, 'utf8')) as Partial<TestArtifactsSidecar> | TestArtifactsEntry[]
      const known = Array.isArray(data) ? data : data.artifacts
      if (Array.isArray(known)) sidecar = { version: TEST_ARTIFACTS_SIDECAR_VERSION, artifacts: known }
    } catch {
      // No sidecar yet, or one this writer cannot read: start a new one.
    }
    sidecar.artifacts.push(...entries)
    const temp = `${path}.${process.pid}.tmp`
    await writeFile(temp, JSON.stringify(sidecar, null, 2))
    await rename(temp, path)
  }

  const write: ArtifactWriter['write'] = async (session, name, file) => {
    const caseDir = join(root, slugOf(name))
    await mkdir(caseDir, { recursive: true })
    const artifacts: TestArtifact[] = []
    const screenshot = join(caseDir, 'screenshot.png')
    if (!session.page.isClosed()) {
      const saved = await session.page.screenshot({ path: screenshot, fullPage: true }).then(() => true, () => false)
      if (saved) artifacts.push({ kind: 'screenshot', path: shown(screenshot) })
    }
    const consolePath = join(caseDir, 'console.json')
    await writeFile(consolePath, JSON.stringify(session.console(), null, 2))
    artifacts.push({ kind: 'console', path: shown(consolePath) })
    const networkPath = join(caseDir, 'network.json')
    await writeFile(networkPath, JSON.stringify(session.network(), null, 2))
    artifacts.push({ kind: 'network', path: shown(networkPath) })
    const entries = artifacts.map((artifact): TestArtifactsEntry => ({ name, ...(file != null ? { file } : {}), ...artifact }))
    const done = queue.then(async () => { await record(entries) })
    queue = done.catch(() => undefined)
    await done

    return artifacts
  }

  return { write }
}

import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { FakeModelScriptError } from '../errors.js'
import type { FakeModelScriptEntry, ScriptFixtureHelper } from './types.js'

export const createScriptFixtureHelper = (): ScriptFixtureHelper => {
  const read: ScriptFixtureHelper['read'] = async path => {
    let data: unknown
    try {
      data = JSON.parse(await readFile(resolve(process.cwd(), path), 'utf8'))
    } catch (error) {
      throw new FakeModelScriptError(`${path} could not be read as JSON (${error instanceof Error ? error.message : String(error)})`)
    }
    const entries = Array.isArray(data)
      ? data
      : data != null && typeof data === 'object' ? (data as { entries?: unknown }).entries : undefined
    if (!Array.isArray(entries)) throw new FakeModelScriptError(`${path} holds no list of entries`)

    return entries as FakeModelScriptEntry[]
  }

  return { read }
}

export const scriptFixtureHelper = createScriptFixtureHelper()

/** @deprecated Use `scriptFixtureHelper.read`. */
export const readScriptFixture = async (path: string): Promise<FakeModelScriptEntry[]> => await scriptFixtureHelper.read(path)

import { afterEach, beforeEach, describe, expect, test } from 'bun:test'
import { spawn } from 'node:child_process'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { configureLog, logStateHelper, resetLog, restoreConsole, type NativeConsole } from '@owlmeans/log'

import { makeDetachedRecordUtils } from '../src/executor/detached.js'
import { makeExecutorLog } from '../src/executor/log.js'

/**
 * The local executor's own lines: structured `@owlmeans/log` calls pinned to stderr when the host gave no line
 * callback, the old `message name=value …` line when it did — and, in a connector's process (the SDK context plus the
 * executor, what a stdio MCP server runs), nothing at all on stdout, which is the protocol channel.
 */
const written: Array<{ method: string, line: string }> = []
let saved: NativeConsole

beforeEach(() => {
  resetLog()
  written.length = 0
  const native = logStateHelper.nativeConsole()
  saved = { ...native }
  for (const method of Object.keys(native) as Array<keyof NativeConsole>) {
    native[method] = (...args: unknown[]) => { written.push({ method, line: String(args[0]) }) }
  }
})

afterEach(() => {
  restoreConsole()
  Object.assign(logStateHelper.nativeConsole(), saved)
  resetLog()
})

describe('executor log', () => {
  test('without a line callback every line goes through @owlmeans/log on stderr, an error as the record\'s error', () => {
    configureLog({ level: 'debug' })
    const log = makeExecutorLog()
    log.debug('Executing command', { type: 'files', command: 'read-file' })
    log.info('Check job started', { jobId: 'j1' })
    log.warn('A run folder was not pruned', { dir: '/tmp/x', error: new Error('EACCES: permission denied') })

    expect(written.map(entry => entry.method)).toEqual(['error', 'error', 'error'])
    expect(written[0].line).toMatch(/DEBUG \[viable-sdk:executor\] Executing command type=files command=read-file$/)
    expect(written[1].line).toMatch(/INFO  \[viable-sdk:executor\] Check job started jobId=j1$/)
    expect(written[2].line).toContain('WARN  [viable-sdk:executor] A run folder was not pruned dir=/tmp/x')
    expect(written[2].line).toContain('EACCES: permission denied')
  })

  test('the process stream does not matter: the executor\'s lines stay on stderr', () => {
    configureLog({ stream: 'level' })
    makeExecutorLog().info('Test stack ready', { stackId: 's1', web: 5473 })

    expect(written).toHaveLength(1)
    expect(written[0].method).toBe('error')
  })

  test('a host\'s line callback keeps receiving one rendered line per call — values as fields, an error by its message', () => {
    const lines: string[] = []
    const log = makeExecutorLog(line => { lines.push(line) })
    log.debug('Executing command', { type: 'shell', command: 'build' })
    log.info('Test stack coming up', { stackId: 's1', apps: ['main', 'crm'], skipped: undefined })
    log.warn('A check job relay token was not released', { jobId: 'j1', error: new Error('relay down'), token: 'abcdefgh12345678' })

    expect(lines).toEqual([
      'Executing command type=shell command=build',
      'Test stack coming up stackId=s1 apps=["main","crm"]',
      'A check job relay token was not released jobId=j1 error=relay down token=[redacted]',
    ])
    expect(written).toEqual([])
  })

  test('the detached records report a failed write through the structured log, never as a throw', async () => {
    const lines: string[] = []
    const records = makeDetachedRecordUtils(makeExecutorLog(line => { lines.push(line) }))
    const root = await mkdtemp(path.join(os.tmpdir(), 'viable-sdk-log-'))
    try {
      const blocker = path.join(root, 'file')
      await writeFile(blocker, 'not a directory')
      await records.write(path.join(blocker, 'state.json'), { ok: true })
    } finally {
      await rm(root, { recursive: true, force: true })
    }

    expect(lines).toHaveLength(1)
    expect(lines[0]).toStartWith(`A detached state file was not written file=${path.join(root, 'file', 'state.json')} error=`)
    expect(lines[0]).not.toContain('error=Error:')
  })

  test('a connector\'s process — the SDK context and the executor — writes nothing to stdout', async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), 'viable-sdk-stdio-'))
    await writeFile(path.join(root, 'README.md'), '# fixture\n')
    const src = path.join(import.meta.dir, '../src')
    const script = `
import { configureLog, logger } from '@owlmeans/log'
import { CONNECT_TOKEN_PREFIX, SlotCommandType, SlotFileCommand } from '@owlmeans/viable-common'
import { makeSdkContext } from ${JSON.stringify(path.join(src, 'context/index.ts'))}
import { makeLocalSlotExecutor } from ${JSON.stringify(path.join(src, 'executor/index.ts'))}

// Port 9 is discard: nothing here calls the platform.
await makeSdkContext({ apiUrl: 'http://127.0.0.1:9', token: CONNECT_TOKEN_PREFIX + 'offline_test_token' })
configureLog({ level: 'debug' })
const executor = makeLocalSlotExecutor(${JSON.stringify(root)})
await executor.execute({ type: SlotCommandType.Files, command: SlotFileCommand.ReadFile, args: { filePath: 'README.md' } })
logger('a-library').info('A library line', { id: 1 })
console.info('A console line')
console.log('A console log')
`
    try {
      const { code, stdout, stderr } = await new Promise<{ code: number | null, stdout: string, stderr: string }>((resolve, reject) => {
        const child = spawn(process.execPath, ['-e', script], { cwd: path.join(import.meta.dir, '..'), stdio: ['ignore', 'pipe', 'pipe'] })
        let out = ''
        let err = ''
        child.stdout.on('data', chunk => { out += String(chunk) })
        child.stderr.on('data', chunk => { err += String(chunk) })
        child.once('error', reject)
        child.once('exit', exitCode => { resolve({ code: exitCode, stdout: out, stderr: err }) })
      })

      expect(code).toBe(0)
      expect(stdout).toBe('')
      expect(stderr).toContain('[viable-sdk:executor] Executing command type=files command=')
      expect(stderr).toContain('[a-library] A library line id=1')
      expect(stderr).toContain('A console line')
      expect(stderr).toContain('A console log')
    } finally {
      await rm(root, { recursive: true, force: true })
    }
  }, 30_000)
})

import { describe, expect, it } from 'bun:test'
import { spawn } from 'node:child_process'
import { createServer } from 'node:net'
import path from 'node:path'

const fixture = path.join(import.meta.dir, '_fixtures', 'hold-leave.ts')

const freePort = async (): Promise<number> => await new Promise((resolve, reject) => {
  const probe = createServer()
  probe.once('error', reject)
  probe.listen(0, '127.0.0.1', () => {
    const { port } = probe.address() as { port: number }
    probe.close(() => resolve(port))
  })
})

interface Ended { code: number | null, signal: NodeJS.Signals | null, out: string, tookMs: number }

/** Start the fixture, wait until it holds its port, send SIGTERM, and report how it ended (killed after `graceMs`). */
const terminate = async (mode: string, graceMs: number): Promise<Ended> => {
  const port = await freePort()
  const child = spawn('bun', [fixture, `${port}`, mode], { stdio: ['ignore', 'pipe', 'pipe'] })
  let out = ''
  child.stdout.on('data', chunk => { out += `${chunk}` })
  child.stderr.on('data', chunk => { out += `${chunk}` })
  const deadline = Date.now() + 20_000
  while (!out.includes('holding') && Date.now() < deadline) {
    await new Promise(resolve => setTimeout(resolve, 25))
  }
  expect(out).toContain('holding')
  expect((await fetch(`http://127.0.0.1:${port}/healtz`)).status).toBe(200)

  const sent = Date.now()
  const ended = new Promise<Ended>(resolve => {
    child.once('exit', (code, signal) => resolve({ code, signal, out, tookMs: Date.now() - sent }))
  })
  child.kill('SIGTERM')
  const killer = setTimeout(() => child.kill('SIGKILL'), graceMs)
  const result = await ended
  clearTimeout(killer)

  return { ...result, out }
}

/**
 * A worker's hold is never released, so it used to be what kept the process alive after the queue had stopped on
 * SIGTERM: every rebuild in a preview waited the whole kill grace for it, and every production rollout the pod's.
 */
describe('holdApiPort — a hold that is the process\'s only server leaves on SIGTERM', () => {
  it('awaits `leave`, then exits 0 — well inside a supervisor\'s grace', async () => {
    const ended = await terminate('leave', 5_000)

    expect(ended.out).toContain('leave:ran')
    expect(ended.out).toContain('library:stopped-consuming')
    expect(ended.code).toBe(0)
    expect(ended.signal).toBeNull()
    expect(ended.tookMs).toBeLessThan(3_000)
  }, 40_000)

  it('still exits when leaving fails: the failure is logged, the process does not stay', async () => {
    const ended = await terminate('throws', 5_000)

    expect(ended.out).toContain('leave:ran')
    expect(ended.code).toBe(0)
  }, 40_000)

  it('does nothing about the signal without `leave`: such a hold stays until it is killed', async () => {
    const ended = await terminate('none', 700)

    expect(ended.out).not.toContain('leave:ran')
    expect(ended.signal).toBe('SIGKILL')
  }, 40_000)
})

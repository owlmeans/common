import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { configureLog, logConfig } from '@owlmeans/log'
import { TestEnv, TestLevel } from '@owlmeans/viable-common'
import { testEnvHelper } from '../src/env.js'
import { TestKitMisconfigured } from '../src/errors.js'
import { startFakeModel } from '../src/model.js'
import { preloadHelper } from '../src/preload/install.js'

/** The environment table read per level, and how a preload settles its model. Offline (loopback only). */

const saved = { url: process.env[TestEnv.ModelUrl], key: process.env[TestEnv.ModelKey] }
const stops: (() => Promise<void>)[] = []
let level: ReturnType<typeof logConfig>['level']
beforeAll(() => { level = logConfig().level; configureLog({ level: 'silent' }) })
afterAll(async () => {
  configureLog({ level })
  for (const stop of stops) await stop()
  for (const [name, value] of [[TestEnv.ModelUrl, saved.url], [TestEnv.ModelKey, saved.key]] as const) {
    if (value == null) delete process.env[name]
    else process.env[name] = value
  }
})

describe('viable-test-kit — environment', () => {
  test('reads every variable and names the ones the level misses', () => {
    const apps = [{ name: 'main', webUrl: 'http://127.0.0.1:5173', apiUrl: 'http://127.0.0.1:3000/api' }]
    const env = testEnvHelper.read(TestLevel.Integration, {
      [TestEnv.ModelUrl]: 'http://127.0.0.1:4010/v1',
      [TestEnv.Apps]: JSON.stringify({ apps }),
      [TestEnv.DbSchema]: 'test_integration',
      [TestEnv.ChromiumArgs]: '--disable-dev-shm-usage  --disable-gpu',
      // The stack marker (`TestEnv.Stack`): carried, so never missing.
      VIABLE_TEST_STACK: '1',
    })

    expect(env.apps).toEqual(apps)
    expect(env.dbSchema).toBe('test_integration')
    expect(env.chromiumArgs).toEqual(['--disable-dev-shm-usage', '--disable-gpu'])
    expect(env.missing).toEqual([TestEnv.ModelKey, TestEnv.ProbeTicket, TestEnv.Artifacts])
    expect(testEnvHelper.read(TestLevel.Unit, {}).missing).toEqual([TestEnv.ModelUrl, TestEnv.ModelKey, TestEnv.Artifacts])
  })

  test('picks an app by name, else the stack\'s first — the app the run is about — and refuses what is not a stack', () => {
    const apps = [
      { name: 'shop', webUrl: 'http://127.0.0.1:5174/shop', apiUrl: 'http://127.0.0.1:3010/shop/api' },
      { name: 'main', webUrl: 'http://127.0.0.1:5173', apiUrl: 'http://127.0.0.1:3000/api' },
    ]

    // A stack brought up for `shop` lists it first: a test that names no app reaches it, not `main`.
    expect(testEnvHelper.app(apps).name).toBe('shop')
    expect(testEnvHelper.app([...apps].reverse()).name).toBe('main')
    expect(testEnvHelper.app(apps, 'shop').name).toBe('shop')
    expect(() => testEnvHelper.app(apps, 'nope')).toThrow(TestKitMisconfigured)
    expect(() => testEnvHelper.app([])).toThrow(TestKitMisconfigured)
    expect(() => testEnvHelper.apps('{"apps":[{"name":1}]}')).toThrow(TestKitMisconfigured)
    expect(testEnvHelper.apps('')).toEqual([])
  })
})

describe('viable-test-kit — preload model', () => {
  test('without a model URL: serves the fake on a free port and hands its URL and key to the code under test', async () => {
    const settled = await preloadHelper.model(undefined, undefined)
    stops.push(async () => { await settled.stop?.() })

    expect(settled.handle.scripted).toBe(true)
    expect(process.env[TestEnv.ModelUrl]).toBe(settled.handle.url)
    expect(process.env[TestEnv.ModelUrl]).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/v1$/)
    expect(process.env[TestEnv.ModelKey]).toStartWith('scripted-')
  })

  test('with the executor\'s URL: serves the fake on exactly that port, under /v1, with that key', async () => {
    const probe = await startFakeModel()
    const port = probe.port
    await probe.stop()
    const url = `http://127.0.0.1:${port}/v1`
    const settled = await preloadHelper.model(url, 'scripted-run-1')
    stops.push(async () => { await settled.stop?.() })

    expect(settled.handle.url).toBe(url)
    await settled.handle.script([{ reply: 'ok' }])
    const response = await fetch(`${url}/chat/completions`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: 'Bearer scripted-run-1' },
      body: JSON.stringify({ model: 'm', messages: [{ role: 'user', content: 'hi' }] }),
    })
    expect(response.status).toBe(200)

    // A second process on the same port reaches it through the control API.
    const second = await preloadHelper.model(url, 'scripted-run-1')
    expect(second.stop).toBeUndefined()
    expect((await second.handle.calls()).map(call => call.status)).toEqual([200])
  })

  test('a relay or a foreign server on the port: scripting refuses, nothing is recorded', async () => {
    const relay = await preloadHelper.model('http://relay.example.test/v1', 'token')
    expect(relay.handle.scripted).toBe(false)
    await expect(relay.handle.script([{ reply: 'x' }])).rejects.toThrow(/relay/)
    expect(await relay.handle.calls()).toEqual([])

    const foreign = createServer((_req, res) => { res.writeHead(200, { 'content-type': 'text/plain' }).end('hello') })
    await new Promise<void>(resolve => { foreign.listen(0, '127.0.0.1', resolve) })
    stops.push(async () => { await new Promise<void>(resolve => { foreign.close(() => { resolve() }) }) })
    const taken = await preloadHelper.model(`http://127.0.0.1:${(foreign.address() as AddressInfo).port}/v1`, undefined)
    expect(taken.handle.scripted).toBe(false)
    await taken.handle.assertScripted()
  })
})

import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import type { TestStackTrouble } from '@owlmeans/viable-common'
import { makeDetachedRecordUtils } from '../src/executor/index.js'
import { stackSecretUtils } from '../src/executor/stack/secrets.js'
import { STACK_LOG_EVENT, STACK_TROUBLE_CHARS, STACK_TROUBLE_ENTRIES, STACK_TROUBLE_LOG_BYTES } from '../src/executor/stack/trouble/consts.js'
import { makeStackTroubleUtils } from '../src/executor/stack/trouble.js'

/**
 * What a test stack's servers reported, read from their logs. The logs of the first test are written by the very packages
 * a target logs with, in a process of its own: a change of their format fails here, not in a card's build.
 */
let dir = ''
const quiet = { info: () => undefined, warn: () => undefined }
const { readTail } = makeDetachedRecordUtils(quiet)

beforeAll(async () => { dir = await mkdtemp(path.join(tmpdir(), 'viable-sdk-trouble-')) })
afterAll(async () => { await rm(dir, { recursive: true, force: true }) })

let files = 0
const reading = async (logs: Record<string, string>, secrets: string[] = []): Promise<TestStackTrouble[]> => {
  const written = await Promise.all(Object.entries(logs).map(async ([part, text]) => {
    const file = path.join(dir, `log-${files++}.log`)
    await writeFile(file, text)

    return { part, file }
  }))

  return await makeStackTroubleUtils({ root: '/slot/app', readTail, log: quiet }).read(written, secrets)
}

/** A line of the application's logger, `second` seconds into the minute. */
const line = (second: number, level: string, scope: string, said: string): string =>
  `2026-12-28T10:00:${String(second).padStart(2, '0')}.000Z ${level.padEnd(5)} [${scope}] ${said}`

/** What the target's own process prints: the logger's text or JSON format, the publisher's event lines, an uncaught error. */
const WRITER = `
import { configureLog, logger, addLogPlugin } from '@owlmeans/log'
import { viableSlotPlugin } from '../viable-log/src/index.js'
addLogPlugin(viableSlotPlugin())
configureLog({ format: process.env.FORMAT })
const refused = new Error('500 unscripted model call: schema=Summary tools=[] choice=- asked="Summarize the order"')
const failed = new Error('llm:retry-exceeded:max-retries', { cause: refused })
logger('api:boot').info('Listening', { port: 4100 })
for (const attempt of [1, 2, 3]) {
  logger('llm').warn('Model retry attempt', { model: 'ChatOpenAI', attempt, climb: 0, outputLimit: 4096, reason: 'Error: ' + refused.message })
}
logger('http').error('Request failed', { err: failed, method: 'POST', path: '/api/orders', status: 500, incidentId: crypto.randomUUID() })
logger('jobs').warn('Job attempt failed', { queue: 'orders', name: 'summarize', id: '7', attempt: 1, error: failed }, { event: 'job.fail' })
logger('app').warn('The rate is old', { age: 4 })
setTimeout(() => { throw new TypeError('order is undefined') }, 1)
`

const written = async (format: string): Promise<string> => {
  const proc = Bun.spawn(['bun', '-e', WRITER], {
    cwd: path.resolve(import.meta.dir, '..'), stdout: 'pipe', stderr: 'pipe',
    env: { PATH: process.env.PATH ?? '', FORMAT: format, OWLMEANS_SLOT_EVENTS: '1' },
  })
  const [out, err] = await Promise.all([new Response(proc.stdout).text(), new Response(proc.stderr).text()])
  // Both streams go to one file there; what the runtime prints of the uncaught error comes last.
  return `${out}${err}`
}

describe('what a test stack\'s servers reported', () => {
  test.each(['text', 'json'])('the logger\'s own %s lines: the error with its cause, the failed job, the uncaught error, the refused model call once', async format => {
    const log = await written(format)
    expect(log).toContain(STACK_LOG_EVENT)
    const trouble = await reading({ 'main:api': log })

    expect(trouble.map(entry => entry.part)).toEqual(['model', 'main:api', 'main:api', 'main:api'])
    const [model, request, job, thrown] = trouble
    expect(model.text).toBe('unscripted model call: schema=Summary tools=[] choice=- asked="Summarize the order" (3 times)')
    expect(request.text).toMatch(/^Request failed method="?POST"? path="?\/api\/orders"? status=500: Error: llm:retry-exceeded:max-retries; caused by Error: 500 unscripted model call: schema=Summary/)
    expect(request.text).not.toContain('incidentId')
    expect(job.text).toContain('Job attempt failed queue=')
    expect(job.text).toContain('caused by Error: 500 unscripted model call')
    expect(thrown.text).toMatch(/^TypeError: order is undefined at /)
    // Everything the logger wrote has its time; the runtime prints none.
    for (const entry of [model, request, job]) expect(Date.parse(entry.at ?? '')).toBeGreaterThan(0)
    expect(thrown.at).toBeUndefined()
  })

  test('nothing wrong, no log: nothing', async () => {
    expect(await reading({ 'main:api': [line(1, 'INFO', 'api:boot', 'Listening port=1'), line(2, 'WARN', 'app', 'Slow')].join('\n') })).toEqual([])
    expect(await makeStackTroubleUtils({ root: dir, readTail, log: quiet }).read([{ part: 'worker', file: path.join(dir, 'none.log') }], [])).toEqual([])
    const said: string[] = []
    const log = { ...quiet, warn: (message: string) => { said.push(message) } }
    expect(await makeStackTroubleUtils({ root: dir, readTail: async () => { throw new Error('unreadable') }, log })
      .read([{ part: 'worker', file: path.join(dir, 'none.log') }], [])).toEqual([])
    expect(said).toHaveLength(1)
  })

  test('the servers\' logs are told as one story, the newest last; a trace names the application\'s own calls from the tree', async () => {
    const trouble = await reading({
      'main:api': [
        line(3, 'ERROR', 'http', 'Request failed path=/api/a status=500'), 'TypeError: a.b is not a function',
        '    at call (/slot/app/node_modules/fastify/lib/handle.js:1:1)', '    at open (/slot/app/sources/api/dist/index.js:12:9)',
        '    at next (native:1:11)', line(9, 'ERROR', 'console', 'The page is late'),
      ].join('\n'),
      worker: [line(5, 'ERROR', 'worker', 'Queue worker error queue=orders')].join('\n'),
    })

    expect(trouble).toEqual([
      { part: 'main:api', at: '2026-12-28T10:00:03.000Z', text: 'Request failed path=/api/a status=500: TypeError: a.b is not a function at open (sources/api/dist/index.js:12:9)' },
      { part: 'worker', at: '2026-12-28T10:00:05.000Z', text: 'Queue worker error queue=orders' },
      { part: 'main:api', at: '2026-12-28T10:00:09.000Z', text: 'The page is late' },
    ])
  })

  test('an uncaught error between the logger\'s lines is its own entry, with and without the source around it', async () => {
    const trouble = await reading({
      worker: [
        line(1, 'INFO', 'worker', 'Consuming'), 'error: the queue went away', '      at /slot/app/sources/worker/dist/index.js:3:1',
        line(2, 'ERROR', 'http', 'Request failed'), 'Error: first', '    at a (/slot/app/x.js:1:1)',
        '11 | const order = null', '12 | order.total', '     ^', 'TypeError: null is not an object', '       code: "X",', '',
        '      at /slot/app/sources/worker/dist/index.js:12:1', '', 'Bun v1.4.5 (Linux x64)',
      ].join('\n'),
    })

    expect(trouble.map(entry => entry.text)).toEqual([
      'error: the queue went away at sources/worker/dist/index.js:3:1',
      'Request failed: Error: first at a (x.js:1:1)',
      'TypeError: null is not an object at sources/worker/dist/index.js:12:1',
    ])
  })

  test('a model call that reached nobody is the model\'s trouble; one that was answered on a retry over a bad reply is none', async () => {
    const retry = (second: number, reason: string): string =>
      line(second, 'WARN', 'llm', `Model retry attempt model=ChatOpenAI attempt=${second} reason=${JSON.stringify(reason)}`)
    expect(await reading({ 'main:api': [retry(1, 'Error: Connection error.'), retry(2, 'Error: Connection error.')].join('\n') }))
      .toEqual([{ part: 'model', at: '2026-12-28T10:00:02.000Z', text: 'no model answered the call: Connection error. (2 times)' }])
    expect(await reading({ 'main:api': retry(1, 'Error: llm:validation:/title') })).toEqual([])
  })

  test('the same line stands once, at its last time; ids and attempts do not make it another', async () => {
    const trouble = await reading({
      'main:api': [
        line(1, 'ERROR', 'http', 'Request failed path=/api/a status=500 incidentId=11111111-1111-4111-8111-111111111111'),
        line(2, 'ERROR', 'http', 'Request failed path=/api/b status=500 incidentId=11111111-1111-4111-8111-111111111112'),
        line(3, 'ERROR', 'http', 'Request failed path=/api/a status=500 incidentId=11111111-1111-4111-8111-111111111113'),
      ].join('\n'),
    })

    expect(trouble.map(({ text, at }) => [text, at?.slice(17, 19)])).toEqual([
      ['Request failed path=/api/b status=500', '02'], ['Request failed path=/api/a status=500 (2 times)', '03'],
    ])
  })

  test('bounded: the newest entries of a log\'s end, each cut to its length, its count included', async () => {
    const word = (at: number): string => 'abcdefghijklmnopqrstuvwxyz'[at % 26].repeat(3 + Math.floor(at / 26))
    const many = Array.from({ length: 30 }, (_, at) => line(at, 'ERROR', 'app', `Broken ${word(at)}`))
    const trouble = await reading({ 'main:api': many.join('\n') })
    expect(trouble).toHaveLength(STACK_TROUBLE_ENTRIES)
    expect(trouble.at(-1)?.text).toBe(`Broken ${word(29)}`)

    const long = line(1, 'ERROR', 'app', `Broken ${'long '.repeat(400)}`)
    const [cut] = await reading({ 'main:api': `${long}\n${long}` })
    expect(cut.text).toHaveLength(STACK_TROUBLE_CHARS)
    expect(cut.text).toEndWith('… (2 times)')

    // Only the end of a long log is read, and never the half line it starts with.
    const early = line(1, 'ERROR', 'app', 'Broken early')
    const filler = `${line(2, 'INFO', 'app', 'x'.repeat(200))}\n`.repeat(Math.ceil(STACK_TROUBLE_LOG_BYTES / 200))
    expect((await reading({ 'main:api': `${early}\n${filler}${line(3, 'ERROR', 'app', 'Broken late')}` })).map(entry => entry.text)).toEqual(['Broken late'])
    expect(await reading({ 'main:api': `Error: ${'x'.repeat(STACK_TROUBLE_LOG_BYTES + 100)}` })).toEqual([])
  })
})

describe('no secret of a stack\'s environment leaves it', () => {
  const ENV = {
    OPENAI_API_KEY: 'owner-key-1', DATABASE_URL: 'postgres://stack:p%40ss-word9@127.0.0.1:5999/stack', VALKEY_URL: 'redis://127.0.0.1:6999/0',
    OIDC_SECRET: 'quoted"and\\slashed', SIGNING_PEM_PRIVATE_KEY: '-----BEGIN-----\nMIIEabcdef0123\n-----END-----', MAIL_PASSWORD: 'pin7',
    // An owner names a variable freely: what reads as a generated value is taken for one.
    CRM_ACCOUNT: 'aB3dE5fG7hJ9kL1mN3pQ', SMTP: 'https://robot:hunter22@mail.example.org',
    // What a repair has to read stays readable.
    BACKEND_PORT: '25400', FRONTEND_HOST: 'app-17.preview.example.org', TMPDIR: '/slot/App1/.viable/stacks/stack-1/tmp',
    MAX_TOKENS: '4096', FEATURE_KEY: 'true', VIABLE_MODEL_URL: 'http://127.0.0.1:25600/v1', APP_SECRET: '',
  }
  const secrets = stackSecretUtils.of(ENV)

  test('the values of secret-named and secret-looking variables, a connection string\'s password and each line of a key', () => {
    expect(secrets.toSorted()).toEqual([
      '-----BEGIN-----\nMIIEabcdef0123\n-----END-----', '-----BEGIN-----', '-----END-----', 'MIIEabcdef0123', 'aB3dE5fG7hJ9kL1mN3pQ',
      'https://robot:hunter22@mail.example.org', 'hunter22', 'owner-key-1', 'p%40ss-word9', 'p@ss-word9', 'pin7',
      ENV.DATABASE_URL, 'quoted"and\\slashed', 'redis://127.0.0.1:6999/0',
    ].toSorted())
  })

  test('a password that was never encoded, one that decodes to nothing, a store without a user', () => {
    expect(stackSecretUtils.of({ A: 'postgres://u:p@ss%zz1@h/db', B: 'redis://:queue-pass@h:1/0' }))
      .toEqual(['postgres://u:p@ss%zz1@h/db', 'p@ss%zz1', 'redis://:queue-pass@h:1/0', 'queue-pass'])
  })

  test('a variable its host names is a secret whatever it is called and looks like; without the name it is a word', async () => {
    const owner = { SHOP_GREETING: 'wintergreen', CRM_YEAR: '2026', CRM_WORD: 'error', CRM_LIVE: 'true', CRM_PIN: '42' }
    expect(stackSecretUtils.of(owner)).toEqual([])
    const named = stackSecretUtils.of(owner, ['SHOP_GREETING', 'CRM_YEAR', 'CRM_WORD', 'CRM_LIVE', 'CRM_PIN', 'NOT_SET'])
    // A switch and a value too short to be told from a number stay.
    expect(named).toEqual(['wintergreen', '2026', 'error'])

    const log = [
      line(1, 'ERROR', 'crm', 'Refused word=wintergreen year=2026 live=true status=500'),
      JSON.stringify({ time: '2026-12-28T10:00:02.000Z', level: 'error', scope: 'crm', msg: 'Not sent', data: { word: 'wintergreen' }, err: { name: 'Error', message: 'wintergreen is wrong', cause: { name: 'Error', message: 'in 2026' } } }),
    ].join('\n')
    // The log is read before it is cleaned: a value that is a word of its format (a year, a level) hides no line.
    expect(await reading({ 'main:api': log }, named)).toEqual([
      { part: 'main:api', at: '2026-12-28T10:00:01.000Z', text: 'Refused word=[redacted] year=[redacted] live=true status=500' },
      { part: 'main:api', at: '2026-12-28T10:00:02.000Z', text: 'Not sent word="[redacted]": Error: [redacted] is wrong; caused by Error: in [redacted]' },
    ])
    expect((await reading({ 'main:api': log }))[0].text).toContain('word=wintergreen year=2026')
  })

  test('none of them stands in an entry, however the line writes it; the rest of the line does', async () => {
    const trouble = await reading({
      'main:api': [
        line(1, 'ERROR', 'app', 'Refused key=owner-key-1 pin=pin7 spinning7 port=25400'),
        line(2, 'ERROR', 'app', `Not connected url=${ENV.DATABASE_URL} with p@ss-word9 host=app-17.preview.example.org`),
        line(3, 'ERROR', 'app', `Sent data=${JSON.stringify({ body: ENV.OIDC_SECRET, crm: ENV.CRM_ACCOUNT })}`),
        `${line(4, 'ERROR', 'http', 'Request failed')} errorCause=${JSON.stringify(JSON.stringify({ name: 'Error', message: `bad ${ENV.OIDC_SECRET} and ${ENV.SIGNING_PEM_PRIVATE_KEY}` }))}`,
        line(5, 'ERROR', 'app', 'Called with Authorization: Bearer abcdef.ghijkl-123 and sk-proj-abcdefghijklmnop'),
        // A logger cuts long texts: the beginning of a value is as much a secret.
        line(6, 'ERROR', 'app', 'Cut one=aB3dE5fG7hJ9kL… two=postgres://stack:p%40ss'),
        line(7, 'WARN', 'llm', `Model retry attempt attempt=1 reason=${JSON.stringify('Error: 500 unscripted model call: schema=- tools=[] choice=- asked="use owner-key-1 now"')}`),
      ].join('\n'),
    }, secrets)

    const all = JSON.stringify(trouble)
    for (const value of [...secrets, 'aB3dE5fG7hJ9', 'p%40ss', 'abcdef.ghijkl', 'sk-proj', 'MIIE', 'slashed']) {
      expect(trouble.filter(entry => new RegExp(`(?<!\\w)${RegExp.escape(value)}`).test(entry.text))).toEqual([])
    }
    expect(trouble).toHaveLength(7)
    expect(trouble[0].text).toBe('Refused key=[redacted] pin=[redacted] spinning7 port=25400')
    expect(trouble[1].text).toBe('Not connected url=[redacted] with [redacted] host=app-17.preview.example.org')
    expect(trouble[6]).toMatchObject({ part: 'model', text: 'unscripted model call: schema=- tools=[] choice=- asked="use [redacted] now"' })
    expect(all).toContain('Request failed; caused by Error: bad [redacted] and')
  })
})

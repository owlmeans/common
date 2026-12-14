/** Something the kit needs is missing or malformed — an environment variable, a file, an option. */
export class TestKitMisconfigured extends Error {
  constructor (what: string) {
    super(`viable-test-kit: ${what}`)
    this.name = 'TestKitMisconfigured'
  }
}

/**
 * The fake model answered a call with a refusal — a call no script entry matched, or a scripted
 * reply that did not fit the schema the call asked for. Raised by `assertScripted()`, which the
 * preloads run after every test, so a test that made such a call fails naming what was asked.
 */
export class FakeModelError extends Error {
  constructor (message: string) {
    super(message)
    this.name = 'FakeModelError'
  }
}

/** A script entry the fake model cannot take. */
export class FakeModelScriptError extends TypeError {
  constructor (message: string) {
    super(`fake model script: ${message}`)
    this.name = 'FakeModelScriptError'
  }
}

/** A job `kit.jobs.run` enqueued did not end in time — nothing consumed it, or its processor ran long. */
export class TestJobTimeout extends Error {
  constructor (message: string) {
    super(`viable-test-kit: ${message}`)
    this.name = 'TestJobTimeout'
  }
}

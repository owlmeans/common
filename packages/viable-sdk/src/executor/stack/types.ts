import type { TestAiMode, TestLevel, TestStackAnswer, TestStackRef, TestStackUpArgs } from '@owlmeans/viable-common'
import type { LocalShellHelper } from '../shell/types.js'
import type { LocalPortOptions, LocalTestOptions } from '../types.js'

/**
 * `TestStackUpArgs` as the local executor reads it: the wire body, plus the level whose scratch schema
 * and key prefix the stack runs on. The level is optional — scripted stacks default to `integration`,
 * proxied ones (a browser run) to `e2e` — and a job against the stack always receives the stack's own.
 */
export interface LocalTestStackUpArgs extends TestStackUpArgs {
  level?: TestLevel
  /** The app a run is about: every app (or `apps`) comes up with it, that one listed first (`TestStackUpArgs.app`). */
  app?: string
}

/** What a check job against a stack receives from it. */
export interface TestStackEnv {
  ai: TestAiMode
  level: TestLevel
  /** `TestEnv` names to values: the model endpoint, the apps, the probe ticket, the scratch schema, the stack marker. */
  env: Record<string, string>
  /**
   * The backend variables a job against the stack shares with its servers: `VALKEY_PREFIX`, the key prefix its
   * queues live under — so a test enqueues where the stack's worker consumes (`kit.jobs`).
   */
  backend?: Record<string, string>
}

/**
 * The hermetic test stack of one directory — the local answer to `TestStackUp`, `TestStackStatus` and
 * `TestStackDown`.
 *
 * A stack is the regular build, then every chosen app's api and the worker started from it on the run's
 * test ports (`targetPortsHelper.plan(offset).test`), on a scratch schema (`DATABASE_SCHEMA=test_<level>`),
 * a key prefix of its own (`VALKEY_PREFIX=<run>:<level>:`), the probe identity enabled
 * (`HTTP_ERROR_EXPOSURE=development`, the ticket in its own `TMPDIR`), plain-HTTP URLs (`APP_UNSECURE=true`:
 * the api's sign-in redirect points at the stack, not at `https://`), the model env and the stack marker
 * (`VIABLE_TEST_STACK=1`), and every app's browser bundle — built for the stack's web port — served by one
 * `createLocalServer`. `app` lists that app first (added to `apps` when they leave it out): the stack's first app
 * is the one a test that names none reaches. One stack per directory; every answer is a `TestStackAnswer` and
 * nothing here throws for a bad request.
 */
export interface TestStackHelper {
  /** Validate, then bring the stack up in the background and answer at once (`started: true`, `ready: false`). */
  up: (args: LocalTestStackUpArgs) => Promise<TestStackAnswer>
  /** Whether it is ready (its apps' URLs then), still coming up, or failed (`error`). */
  status: (ref: TestStackRef) => Promise<TestStackAnswer>
  /** Stop every process it started, close its web server, remove its ticket. Idempotent. */
  down: (ref: TestStackRef) => Promise<TestStackAnswer>
  /** The environment a check job against a READY stack receives; the refusal text otherwise. */
  envOf: (stackId: string) => Promise<TestStackEnv | string>
}

/** What a test-stack helper is bound to beyond its directory. */
export interface TestStackDeps extends LocalPortOptions {
  /** The shell the stack builds with — the very Build job the preview uses. */
  shell: LocalShellHelper
  tests?: LocalTestOptions
  log?: (line: string) => void
}

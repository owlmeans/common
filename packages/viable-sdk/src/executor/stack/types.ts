import type { SlotAppClaim, TestAiMode, TestLevel, TestStackAnswer, TestStackRef, TestStackUpArgs } from '@owlmeans/viable-common'
import type { LocalServer, LocalServerOptions } from '../../run/types.js'
import type { LocalShellHelper } from '../shell/types.js'
import type { LocalTestHostDeps, TestHostPorts } from '../types.js'

/**
 * `TestStackUpArgs` as a host reads it: the wire body, plus the level whose scratch schema and key prefix the stack
 * runs on. The level is optional — scripted stacks default to `integration`, proxied ones (a browser run) to `e2e` —
 * and a job against the stack always receives the stack's own. Each app's browser bundle is built for the stack's
 * web port unless the caller says no browser opens it (`web: false`). A host's own fields (a publisher's relay and the
 * project's permissions) travel beside them to its ports.
 */
export interface LocalTestStackUpArgs extends TestStackUpArgs {
  level?: TestLevel
  /** The app a run is about: every app (or `apps`) comes up with it, that one listed first (`TestStackUpArgs.app`). */
  app?: string
  /** `false`: no browser opens the stack — its browser bundles are not built (`TestStackUpArgs.web`). */
  web?: boolean
}

/** What a check job against a stack receives from it. */
export interface TestStackEnv {
  ai: TestAiMode
  level: TestLevel
  /**
   * `TestEnv` names to values — the model endpoint, the apps, the probe ticket, the scratch schema, the identities, the
   * stack marker — and what the stack's sign-in hands its jobs beside them (the IAM mock's reset).
   */
  env: Record<string, string>
  /**
   * The backend variables a job against the stack shares with its servers: the queue store its worker consumes
   * (`VALKEY_PREFIX`, and `VALKEY_URL` where the stack has a store of its own) — so a test enqueues where the stack's
   * worker consumes (`kit.jobs`).
   */
  backend: Record<string, string>
}

/** One cookie of a persona's sign-in at a stack's IAM mock (Playwright's `addCookies` shape). */
export interface TestPersonaCookie {
  name: string
  value: string
  url?: string
  domain?: string
  path?: string
  expires?: number
  httpOnly?: boolean
  secure?: boolean
  sameSite?: 'Strict' | 'Lax' | 'None'
}

/**
 * The hermetic test stack of one tree — the answer to `TestStackUp`, `TestStackStatus` and `TestStackDown`, on a
 * laptop (`makeTestStackHelper`) and in a slot (the publisher's ports over `makeTestStackSupervisor`) alike.
 *
 * A stack is the tree's server side built, then every chosen app's api and the worker started from it on the test
 * ports (`targetPortsHelper.plan(offset).test`) with the stack marker (`VIABLE_TEST_STACK=1`), on a scratch schema
 * (`DATABASE_SCHEMA=test_<level>`), a queue store of its own (the host's `valkeyEnv`), the probe identity enabled
 * (`HTTP_ERROR_EXPOSURE=development`, the ticket in its own `TMPDIR`), plain-HTTP URLs on `localhost`
 * (`APP_UNSECURE=true`: the api's sign-in redirect points at the stack), the host's sign-in (an IAM mock, where it
 * has one) and the model env; every app's browser bundle is built again for the stack's web port and served with the
 * apis behind it by one `createLocalServer`. `app` lists that app first (added to `apps` when they leave it out). The
 * tree is checked again immediately before each server is spawned; a stack nobody takes down ends at its maximum age;
 * `down` removes its whole folder. One stack per tree; every answer is a `TestStackAnswer` and nothing here throws for
 * a bad request.
 */
export interface TestStackHelper {
  /** Validate, then bring the stack up in the background and answer at once (`started: true`, `ready: false`). */
  up: (args: LocalTestStackUpArgs) => Promise<TestStackAnswer>
  /**
   * Whether it is ready (its apps' URLs then), still coming up, or failed (`error`) — of a ready and a failed one also
   * what its servers reported going wrong (`trouble`).
   */
  status: (ref: TestStackRef) => Promise<TestStackAnswer>
  /**
   * Stop every process it started, close its web server and its sign-in, remove its folder — its logs with it, so what
   * they reported is answered once more (`trouble`). Idempotent.
   */
  down: (ref: TestStackRef) => Promise<TestStackAnswer>
  /** The environment a check job against a READY stack receives; the refusal text otherwise. */
  envOf: (stackId: string) => Promise<TestStackEnv | string>
  /** How a browser signs a persona in on a ready stack: its IAM mock's cookies; `null` without one. */
  personaCookies: (stackId: string, persona: string) => Promise<TestPersonaCookie[] | null>
  /**
   * The stack whose bring-up is building this tree now (a web build may be writing the tree), by id; `null` when none
   * is. A Build of the same tree waits for it to finish.
   */
  building: () => string | null
}

/** viable-sdk's `createLocalServer`, as a stack serves its webs and apis with it. */
export interface LocalServerFactory {
  (getWebDir: () => string, options?: LocalServerOptions): LocalServer
}

/** A stack as its queue store is chosen for. */
export interface TestStackIdentity {
  stackId: string
  level: TestLevel
}

/** The probe ticket a stack writes for its apis (the test kit's `ProbeTicket`). */
export interface TestProbeTicket {
  secret: string
  /** Epoch milliseconds. */
  expiresAt: number
}

/** What a stack's sign-in is opened with, once the stack's ports are free. */
export interface TestStackIamRequest {
  stackId: string
  /** The loopback port it binds (`plan.test.iam`). */
  port: number
  /** The stack's web origins (`http://localhost:<web>`, `http://127.0.0.1:<web>`). */
  webs: string[]
  /** The stack's apps, the one a run is about first. */
  apps: SlotAppClaim[]
  /** The stack's temp directory (`TMPDIR`), absolute: where its identities files go. */
  tmp: string
  ticket: TestProbeTicket
  /** The `TestStackUp` arguments as they came: a host's own fields (the project's permissions). */
  args: object
}

/** A stack's sign-in, open: what its servers and jobs are given, and how it ends. */
export interface TestStackIamSession {
  /** What the stack's servers sign in with (the OIDC issuer and client). */
  env: Record<string, string>
  /** What a job on the stack receives beside the test variables (the mock's reset). */
  jobEnv: Record<string, string>
  /** The personas' sign-in identities file, absolute — `VIABLE_TEST_IDENTITIES` of a job on the stack. */
  identities?: string
  /** Each persona's cookies at the mock; `null` for a persona it does not know. */
  cookies: (persona: string) => TestPersonaCookie[] | null
  stop: () => Promise<void>
}

/** The sign-in a host gives its stacks in place of the tree's own (a publisher's IAM mock). */
export interface TestStackIamPort {
  /** Open it for a stack coming up; `null` keeps the tree's own sign-in (the mock is not in this runtime). */
  open: (request: TestStackIamRequest) => Promise<TestStackIamSession | null>
}

/**
 * What a test stack needs of the host that brings it up, beyond the ports every test command takes: the tree's apps
 * and packages, its builds, the environment its servers run with, the queue store, the sign-in and the web server.
 */
export interface TestStackPorts extends TestHostPorts {
  /** The apps the tree serves (`main` first), as claims. */
  apps: () => SlotAppClaim[]
  /**
   * The apis of their own the tree serves beside them — what other programs call: no browser bundle, nobody signs in
   * there. Every stack runs them, whichever apps it was asked for: a program's call is answered at `/<mount>/api` on the
   * stack's web port as on the public host, and they are listed after the apps (`webUrl`: the stack's own root). Absent: none.
   */
  apis?: () => SlotAppClaim[]
  /** Build what a stack runs from the CURRENT tree — the libraries, the named apps' and apis' packages, the worker. Error text or `null`. */
  buildServer: (apps: readonly string[]) => Promise<string | null>
  /**
   * Build one app's browser bundle with `env` over its own build environment and put it at `into`, the preview
   * keeping (or getting back) its own bundle. Error text or `null`. Never asked for a stack started `web: false`.
   */
  buildWeb: (app: SlotAppClaim, env: Record<string, string>, into: string) => Promise<string | null>
  /** The api package of an app, or of an api of its own, absolute; `null` for one the tree does not have. */
  apiDir: (app: SlotAppClaim) => string | null
  /** The worker package, absolute; `null` when the tree has none. */
  workerDir: () => string | null
  /** The environment an app's api runs with outside the stack (database, queue store, secrets, the tree's own). */
  apiEnv: (app: SlotAppClaim) => Promise<Record<string, string>>
  /** The environment the worker runs with outside the stack. */
  workerEnv: () => Promise<Record<string, string>>
  /**
   * The variables of those environments whose values are secrets whatever they are called or look like — a project's own,
   * which its owner names freely. Asked once, before the servers start; their values are taken out of everything the stack
   * quotes from a log. Absent: a secret is known by its variable's name and by its value's look alone.
   */
  secretNames?: () => readonly string[] | Promise<readonly string[]>
  /** The queue store a server of the stack runs on, given its own environment — what a job on the stack gets too. */
  valkeyEnv: (stack: TestStackIdentity, base: Record<string, string>) => Record<string, string>
  /**
   * Drop the schema a stack keeps its data in, with the jobs its queue store holds. Asked once per start, its servers
   * stopped, when the database is what refused them: rows of an earlier application a new rule forbids, a migration over a
   * table that is no more the one it expects. Rejects when it could not. Absent: the host leaves the data to its owner.
   */
  resetData?: (stack: TestStackIdentity, schema: string) => Promise<void>
  /** The stack's sign-in; absent: the tree's own. */
  iam?: TestStackIamPort
  /** The stack's web server; `null` when this runtime carries none (a stack is then unavailable). */
  server: () => Promise<LocalServerFactory | null>
  /** How long a stack may take to answer ready once its processes are spawned; default `TEST_STACK_READY_WINDOW`. */
  readyWindowMs?: number
  /** How long a stack lives past its last use before it is taken down and failed; default `TEST_STACK_MAX_AGE`. */
  maxAgeMs?: number
}

/** What the local executor's test stack is bound to beyond its directory. */
export interface TestStackDeps extends LocalTestHostDeps {
  /** The shell the stack builds with — the very Build job the preview uses. */
  shell: LocalShellHelper
}

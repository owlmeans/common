import { useEffect } from 'react'
import type { FC, ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import type { RouteObject } from '@owlmeans/router'
import { makeBrowserRouterPlugin } from '@owlmeans/web-router'
import { DISPATCHER } from '@owlmeans/auth'
import { guardRefusalOf, handler, useNavigate } from '../../../src/index.js'
import { Context } from '../../../src/context.js'
import { createRouteRenderer } from '../../../src/utils/route.js'
import type { RendererParams } from '../../../src/utils/types.js'

/*
 * Guarded screens rendered by `createRouteRenderer` behind the OwlMeans browser router, over a
 * context that holds three client guards: one with a session, one without, one that fails. A
 * screen's guards come from its entrypoint (`getGuards()`); the dispatcher is an entrypoint of its
 * own at `/guard/dispatcher`, and the `away` entrypoint answers an absolute address (another
 * service's screen), for the non-local `replace`.
 */

const plugin = makeBrowserRouterPlugin()
const origin = window.location.origin

const guard = (token: string | null | 'throw') => ({
  authenticated: async () => {
    if (token === 'throw') throw new Error('the store cannot answer')
    return token
  },
})
const guards: Record<string, ReturnType<typeof guard>> = {
  'with-session': guard('Bearer token'),
  'without-session': guard(null),
  failing: guard('throw'),
}
const entrypoints: Record<string, unknown> = {
  [DISPATCHER]: { alias: DISPATCHER, path: () => '/guard/dispatcher' },
  away: { alias: 'away', route: { route: {} }, url: async () => `${origin}/guard/away` },
}

const context = {
  cfg: { service: 'guard-harness', services: {} },
  router: () => plugin,
  service: (alias: string) => guards[alias],
  hasEntrypoint: (alias: string) => entrypoints[alias] != null,
  entrypoint: (alias: string) => entrypoints[alias],
} as unknown as RendererParams['context']

const entrypoint = (alias: string, Component: FC<any>, guarded: string[] = []): RendererParams['module'] => {
  const module: Record<string, unknown> = { alias, path: () => `/guard/${alias}`, getGuards: () => guarded, ctx: context }
  module.handle = handler(Component)({ ref: module as never })

  return module as unknown as RendererParams['module']
}

/** Takes the refusals of its subtree, as a component answering a signed-out visitor itself does. */
const Claiming: FC<{ children?: ReactNode }> = ({ children }) => {
  useEffect(() => guardRefusalOf(context).claim(), [])

  return <>{children}</>
}

const Away: FC = () => {
  const nav = useNavigate()

  return <button id="go-away" onClick={() => { void nav.go('away', { replace: true }) }}>away</button>
}

const screen = (id: string): FC => () => <div id={id}>{id}</div>

/** The way in: an in-app navigation to each screen, so a refusal replaces a pushed entry. */
const Nav: FC = () => {
  const navigate = plugin.useNavigate()

  return <nav id="guard-nav">
    {['open', 'admitted', 'refused', 'failing', 'claimed', 'leave'].map(name =>
      <button key={name} id={`to-${name}`} onClick={() => navigate(`/guard/${name}`)}>{name}</button>)}
  </nav>
}

const route = (path: string, Component: FC<any>, guarded: string[] = []): RouteObject => ({
  path, Component: createRouteRenderer({ context, module: entrypoint(path, Component, guarded), hasChildren: false }),
} as RouteObject)

const routes: RouteObject[] = [{
  path: 'guard',
  children: [
    { index: true, Component: createRouteRenderer({ context, module: entrypoint('index', Nav), hasChildren: false }) } as RouteObject,
    route('open', screen('open')),
    route('admitted', screen('admitted'), ['without-session', 'with-session']),
    route('refused', screen('refused'), ['without-session']),
    route('failing', screen('failing'), ['failing']),
    route('claimed', () => <Claiming><div id="claimed">claimed</div></Claiming>, ['without-session']),
    route('dispatcher', screen('dispatcher')),
    route('away', screen('away')),
    route('leave', Away),
  ],
} as RouteObject]

const Provider = plugin.provider()
const router = plugin.compile(routes)

createRoot(document.getElementById('root')!).render(<Context value={context as never}><Provider router={router} /></Context>)

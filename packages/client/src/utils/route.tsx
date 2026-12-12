import { type FC, type PropsWithChildren, isValidElement, memo, useEffect } from 'react'
import type { EntrypointContextParams, RoutedComponent } from '../types.js'
import { clientRequestHelper } from '@owlmeans/client-entrypoint'
import { provideResponse, type GuardService } from '@owlmeans/entrypoint'
import type { HandledRenderer, RendererParams } from './types.js'
import { guardRefusalOf } from '../guard-refusal.js'


export const createRouteRenderer: (params: RendererParams) => FC = ({ context, module, hasChildren }) => {
  // The memoized renderer of THIS route, kept for as long as its handler answers the same
  // component. Wrapping it anew on every render made a new React type each time, and React
  // remounts a subtree whose type changed: every navigation, even a query-only `?tab=` one,
  // tore down the layout, the screen and the modal host (closing an open `ctx.modal()` dialog
  // and leaving its stack entry behind). A handler that answers another component still gets
  // a fresh wrapper — a different screen is a different type.
  let ensured: { source: FC<PropsWithChildren<{}> | {} | unknown>, component: RoutedComponent } | undefined

  const ensure = (source: FC<PropsWithChildren<{}> | {} | unknown>): RoutedComponent => {
    if (ensured?.source !== source) {
      ensured = { source, component: memo(source) as RoutedComponent }
    }
    return ensured.component
  }

  return () => {
    const params = context.router().useParams()
    const reply = provideResponse()

    // Own guards plus every ancestor's — the same set the request would be judged by. Whether a
    // screen is guarded is a question about THIS list being non-empty, never about the declaration
    // carrying a `guards` property: binding always assigns the array, empty when nothing was
    // declared, and an empty list means an open screen.
    const aliases = module.getGuards()

    // Judged by each guard's CLIENT half — `authenticated()`, the session it holds — never by its
    // server half (`match`/`handle` read a request's headers, which a screen has none of). Any guard
    // answering a session admits the screen, exactly as any matching guard admits a request; none
    // refuses it (`guardRefusalOf`): the dispatcher replaces the page, unless a component inside
    // claims the refusal and answers the visitor itself.
    useEffect(() => {
      if (aliases.length > 0) {
        const guards = aliases.map(guard => context.service<GuardService>(guard))
        const request = clientRequestHelper.provideRequest(module.alias, module.path())
        let canceled = false
        void Promise.all(guards.map(async guard => {
          try {
            return await guard.authenticated(request)
          } catch {
            return null
          }
        })).then(async tokens => {
          if (canceled || tokens.some(token => token != null && token !== '')) {
            return
          }
          await guardRefusalOf(context).refuse(module.alias)
        })

        return () => { canceled = true }
      }
    }, aliases)

    let Renderer: HandledRenderer<{}> = module.handle?.({
      alias: module.alias, path: module.path(),
      params, body: {}, headers: {}, query: {},
    }, reply) as HandledRenderer<{}>

    if (reply.error != null) {
      throw reply.error
    }

    if (isValidElement(Renderer)) {
      return Renderer
    }
    const Outlet = context.router().outlet()
    if (isComponent(Renderer)) {
      const EnsuredRenderer = ensure(Renderer)
      const props: EntrypointContextParams = {
        context, params, alias: module.alias, path: module.path()
      }
      if (hasChildren) {
        return <EnsuredRenderer {...props}><Outlet /></EnsuredRenderer>
      } else {
        return <EnsuredRenderer {...props} />
      }
    }
    if (hasChildren) {
      return <Outlet />
    }
    return undefined
  }
}

const isComponent = <T extends {}>(element: HandledRenderer<T>): element is FC<PropsWithChildren<T> | T | unknown> =>
  element != null && typeof element === 'function' && !isValidElement(element)

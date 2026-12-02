import { useMemo } from 'react'
import type { Navigator } from './types.js'
import { useContext } from './context.js'
import type { ClientEntrypoint } from '@owlmeans/client-entrypoint'

export const useNavigate = (): Navigator => {
  const context = useContext()
  const navigate = context.router().useNavigate()
  const location = context.router().useLocation()
  const navigator: Navigator = useMemo(() => {
    const navigator: Navigator = {
      _navigate: navigate,
      
      navigate: async (entrypoint, request) => {
        const url = await entrypoint.url(request)

        if (url.startsWith('http')) {
          // An address outside this router (another service's screen) is a page load; `replace`
          // swaps the history entry there too, so Back never returns to the page that sent it.
          if (request?.replace === true) {
            globalThis.location.replace(url)
          } else {
            globalThis.location.href = url
          }
        } else {
          navigate(url, {
            state: {
              ...entrypoint.route.route, silent: request?.silent
            },
            replace: request?.replace ?? false
          })
        }
      },

      go: async (target, request) =>
        navigator.navigate(context.entrypoint<ClientEntrypoint<string>>(target), request),

      press: (target, request) => () => {
        void navigator.go(target, request)
      },

      back: async () => {
        navigate(-1)
      },

      pressBack: () => () => {  
        void navigator.back()
      },

      location: () => location
    }

    return navigator
  }, [navigate])

  return navigator
}

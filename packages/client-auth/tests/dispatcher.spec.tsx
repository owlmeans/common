import { describe, expect, test } from 'bun:test'
import { renderToStaticMarkup } from 'react-dom/server'
import { DISPATCHER } from '@owlmeans/auth'
import { Context } from '@owlmeans/client'
import { FLOW_STATE, RESUME_FLOW, type SuspendedLandingRecord } from '@owlmeans/client-flow'
import { HOME } from '@owlmeans/context'
import type { Resource } from '@owlmeans/resource'
import { createStaticResource } from '@owlmeans/static-resource'
import { DispatcherHOC } from '../src/components/dispatcher/component.js'
import { appendLogin } from '../src/login/service.js'
import { makeTestContext, registerScreens } from './context.js'

/** Where the dispatcher goes once somebody is signed in, with `parked` waiting for them. */
const landed = async (parked?: Partial<SuspendedLandingRecord>): Promise<string[]> => {
  const context = makeTestContext()
  context.registerResource(createStaticResource<SuspendedLandingRecord>(FLOW_STATE, 'client-auth-dispatcher-tests'))
  registerScreens(context, [[HOME, '/'], ['kitchen', '/kitchen']])
  context.configure()
  await context.init()
  appendLogin(context)
  const resource = context.resource<Resource<SuspendedLandingRecord>>(FLOW_STATE)
  await resource.delete(RESUME_FLOW).catch(() => undefined)
  if (parked != null) {
    await resource.save({ id: RESUME_FLOW, entrypoint: HOME, query: {}, expiresAt: Date.now() + 60_000, ...parked })
  }

  const went: string[] = []
  Object.assign(context, { router: () => ({ useNavigate: () => (url: string) => { went.push(url) }, useLocation: () => ({}) }) })
  let navigate: () => Promise<void> = async () => {}
  const Dispatcher = DispatcherHOC(props => { navigate = props.navigate; return null })
  renderToStaticMarkup(
    <Context value={context as never}><Dispatcher context={context as never} alias={DISPATCHER} params={{}} /></Context>,
  )
  await navigate()

  return went
}

describe('the dispatcher — where a sign-in ends', () => {
  test('a saved landing keeps its query, on the home page as anywhere else', async () => {
    expect(await landed({ entrypoint: 'kitchen', query: { attempt: 'a1' } })).toEqual([expect.stringMatching(/kitchen\?attempt=a1$/)])
    expect(await landed({ entrypoint: HOME, query: { attempt: 'a1' } })).toEqual([expect.stringMatching(/\/\?attempt=a1$/)])
  })

  test('with nothing saved it is the home page, and nothing else', async () => {
    const [url] = await landed()
    expect(url).not.toContain('?')
  })
})

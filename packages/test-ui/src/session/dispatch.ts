import { BROWSER_ACTIONS, BrowserAction, BrowserConsoleLevel } from './consts.js'
import { BrowserSessionError } from './errors.js'
import type { SessionDispatch } from './types.local.js'
import type { BrowserActionResult, BrowserFormField, BrowserSession, BrowserTarget } from './types.js'

/** The envelope's actions on one session: `{ action, args }` checked and run, the answer as the wire carries it. */
export const makeSessionDispatch = (session: BrowserSession): SessionDispatch => {
  const answer = (result: BrowserActionResult): { ok: boolean, result: unknown, error?: string } =>
    ({ ok: result.ok, result, ...(result.error != null ? { error: result.error } : {}) })

  const run: SessionDispatch['run'] = async (action, args = {}) => {
    const wrong = (key: string, kind: string): BrowserSessionError =>
      new BrowserSessionError(`${action}: args.${key} must be ${kind}`)
    const text = (key: string): string => {
      const value = args[key]
      if (typeof value !== 'string' || value === '') throw wrong(key, 'a non-empty string')
      return value
    }
    const optional = <T>(key: string, kind: string, accepts: (value: unknown) => boolean): T | undefined => {
      const value = args[key]
      if (value == null) return undefined
      if (!accepts(value)) throw wrong(key, kind)
      return value as T
    }
    const optText = (key: string): string | undefined => optional<string>(key, 'a string', value => typeof value === 'string')
    const optNumber = (key: string): number | undefined =>
      optional<number>(key, 'a positive number', value => typeof value === 'number' && Number.isFinite(value) && value > 0)
    const optFlag = (key: string): boolean | undefined => optional<boolean>(key, 'a boolean', value => typeof value === 'boolean')
    const optTarget = (key: string): BrowserTarget | undefined =>
      optional<BrowserTarget>(key, 'a target ({ ref }, { role, name? } or { label })', value => typeof value === 'object')
    const target = (key = 'target'): BrowserTarget => {
      const value = optTarget(key)
      if (value == null) throw wrong(key, 'a target ({ ref }, { role, name? } or { label })')
      return value
    }
    const values = (key: string): string[] => {
      const value = args[key]
      if (typeof value === 'string' && value !== '') return [value]
      if (Array.isArray(value) && value.length > 0 && value.every(item => typeof item === 'string')) return value
      throw wrong(key, 'a string or a list of strings')
    }
    const fields = (): BrowserFormField[] => {
      const value = args.fields
      if (!Array.isArray(value) || value.length === 0
        || !value.every(field => field != null && typeof field === 'object' && 'target' in field && 'value' in field)) {
        throw wrong('fields', 'a list of { target, value }')
      }
      return value as BrowserFormField[]
    }

    try {
      if (args == null || typeof args !== 'object' || Array.isArray(args)) {
        throw new BrowserSessionError(`${action}: args must be an object`)
      }
      switch (action) {
        case BrowserAction.Navigate: return answer(await session.navigate(text('url')))
        case BrowserAction.Back: return answer(await session.back())
        case BrowserAction.Click: return answer(await session.click(target(), { double: optFlag('double') }))
        case BrowserAction.Type: {
          const typed = args.text
          if (typeof typed !== 'string') throw wrong('text', 'a string')
          return answer(await session.type(target(), typed, { submit: optFlag('submit'), slowly: optFlag('slowly') }))
        }
        case BrowserAction.FillForm: return answer(await session.fillForm(fields()))
        case BrowserAction.Select: return answer(await session.select(target(), values('values')))
        case BrowserAction.Check: return answer(await session.check(target(), optFlag('checked') ?? true))
        case BrowserAction.Press: return answer(await session.press(text('key'), optTarget('target')))
        case BrowserAction.Hover: return answer(await session.hover(target()))
        case BrowserAction.Upload: return answer(await session.upload(target(), values('files')))
        case BrowserAction.WaitFor: return answer(await session.waitFor({
          text: optText('text'), textGone: optText('textGone'),
          target: optTarget('target'), targetGone: optTarget('targetGone'), timeMs: optNumber('timeMs'),
        }))
        case BrowserAction.Snapshot:
          return { ok: true, result: await session.snapshot({ target: optTarget('target'), depth: optNumber('depth') }) }
        case BrowserAction.Screenshot:
          return {
            ok: true,
            result: await session.screenshot({ target: optTarget('target'), fullPage: optFlag('fullPage'), name: optText('name') }),
          }
        case BrowserAction.Console: return {
          ok: true,
          result: await session.console({ level: optText('level') as BrowserConsoleLevel | undefined, limit: optNumber('limit') }),
        }
        case BrowserAction.Network: return {
          ok: true,
          result: await session.network({
            urlPattern: optText('urlPattern'), failedOnly: optFlag('failedOnly'),
            includeStatic: optFlag('includeStatic'), limit: optNumber('limit'),
          }),
        }
        case BrowserAction.Close:
          await session.close()
          return { ok: true, result: { closed: await session.whenClosed() } }
        default:
          return { ok: false, error: `unknown action "${action}"; one of: ${BROWSER_ACTIONS.join(', ')}` }
      }
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : String(error) }
    }
  }

  return { run }
}

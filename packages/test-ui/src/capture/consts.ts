import type { BrowserCaptureBounds } from './types.js'

/** Console levels, the most severe first. */
export enum BrowserConsoleLevel {
  Error = 'error',
  Warning = 'warning',
  Info = 'info',
  Debug = 'debug',
}

/** {@link BrowserConsoleLevel}s by severity: a filter keeps its own level and every one before it. */
export const BROWSER_CONSOLE_LEVELS: readonly BrowserConsoleLevel[] = Object.freeze([
  BrowserConsoleLevel.Error, BrowserConsoleLevel.Warning, BrowserConsoleLevel.Info, BrowserConsoleLevel.Debug,
])

/** A capture's default bounds. */
export const BROWSER_CAPTURE_BOUNDS: BrowserCaptureBounds = Object.freeze({
  consoleEntries: 200,
  networkEntries: 300,
  listLimit: 50,
  textBytes: 2_048,
  urlChars: 500,
})

/** Resource types a network listing leaves out unless asked (`includeStatic`) or failed. */
export const BROWSER_STATIC_RESOURCES: readonly string[] =
  Object.freeze(['image', 'stylesheet', 'font', 'script', 'media', 'manifest', 'texttrack'])

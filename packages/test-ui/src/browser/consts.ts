/**
 * A fixed browser context — one viewport, locale, timezone, colour scheme and no motion — so runs
 * compare: what a kit opens its contexts with unless told otherwise.
 */
export const BROWSER_SESSION_DEFAULTS = Object.freeze({
  viewport: Object.freeze({ width: 1280, height: 800 }),
  locale: 'en-US',
  timezoneId: 'UTC',
  colorScheme: 'light' as const,
  reducedMotion: 'reduce' as const,
})

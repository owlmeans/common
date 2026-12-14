/** A refusal of the browser session: an actionable sentence, never a Playwright call log. */
export class BrowserSessionError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'BrowserSessionError'
  }
}

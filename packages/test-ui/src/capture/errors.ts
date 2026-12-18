/** A capture's refusal of a filter: an actionable sentence. */
export class BrowserCaptureError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'BrowserCaptureError'
  }
}

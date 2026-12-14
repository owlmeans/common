import type { IamMockPersona } from '../../types.js'

/** What the persona picker shows. */
export interface PickerPageInput {
  /** The interaction the picker answers; its form submits back to it. */
  uid: string
  /** The client the person is signing in to. */
  client: string
  personas: IamMockPersona[]
  /** Why the picker is shown again (an unknown persona named), read out to assistive technology. */
  notice?: string
}

/** The mock's own pages: plain, accessible HTML that loads nothing from anywhere. */
export interface PageUtils {
  escape: (text: string) => string
  /** One labelled button per persona, plus Cancel. */
  picker: (input: PickerPageInput) => string
  /** A page with a heading and one paragraph (an error, a notice). */
  message: (title: string, text: string) => string
  /** The provider's end-session confirmation: its form, then Sign out / Stay signed in. */
  logout: (form: string, host: string) => string
  /** The page after a sign-out with no redirect back. */
  loggedOut: (client?: string) => string
}

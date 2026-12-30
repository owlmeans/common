import type { DialogSize } from './types.js'
import type { DialogTextKey } from './types.local.js'

/** The lib-tier i18n resource of the dialogs (`i18nHelper.addI18nLib(lng, 'dialog', …)`). */
export const DIALOG_I18N_RESOURCE = 'dialog'

/** How long `ModalHost` keeps a closed body mounted — past the content's 200ms exit animation. */
export const MODAL_UNMOUNT_DELAY = 300

/** What the dialogs say without an i18n instance, and for a key a bundle lacks. */
export const DIALOG_TEXT_EN: Record<DialogTextKey, string> = {
  close: 'Close',
  cancel: 'Cancel',
  confirm: 'Confirm',
  edit: 'Edit',
  back: 'Back',
  save: 'Save',
  working: 'Working…',
}

/** `DialogSize` → the width (and, for `full`, height) classes merged over the content's defaults. */
export const DIALOG_SIZE_CLASSES: Record<DialogSize, string> = {
  sm: 'sm:max-w-md',
  md: 'sm:max-w-lg',
  lg: 'sm:max-w-2xl',
  xl: 'sm:max-w-4xl',
  '2xl': 'sm:max-w-5xl',
  full: 'h-[calc(100dvh-2rem)] sm:max-w-[calc(100%-4rem)] sm:h-[calc(100dvh-4rem)] sm:max-h-[calc(100dvh-4rem)]',
}

/**
 * The record dialog's content: no padding of its own (header, body and footer pad themselves), a
 * full-screen sheet below 640px, centred with its size's width and a height cap from 640px up.
 */
export const RECORD_CONTENT = [
  'gap-0 overflow-hidden p-0',
  'max-sm:inset-0 max-sm:h-dvh max-sm:max-h-none max-sm:w-full max-sm:max-w-none',
  'max-sm:translate-x-0 max-sm:translate-y-0 max-sm:rounded-none max-sm:border-0',
  'sm:max-h-[calc(100dvh-4rem)]',
].join(' ')

/** Pinned above the body; its right side stays clear of the close button (centre 28px in). */
export const RECORD_HEADER = 'border-b border-border px-4 pt-4 pb-3 pr-16 sm:px-6 sm:pt-5 sm:pr-16'

export const RECORD_TITLE = 'leading-tight'

/** The progress line of a busy dialog, right under the header's border. */
export const RECORD_BUSY = 'relative flex shrink-0 flex-col'

/** After how long a dialog that is busy without a label says so in words: a record that opens at once needs none. */
export const RECORD_BUSY_AFTER_MS = 700

/** The body and the footer together: what a busy dialog holds. */
export const RECORD_HELD = 'flex min-h-0 flex-auto flex-col'

/** Pinned between the body and the footer, so a failure is in view wherever the body is scrolled. */
export const RECORD_ERROR = [
  'm-0 shrink-0 border-t border-destructive/30 bg-destructive/10 px-4 py-2.5 text-sm text-destructive sm:px-6',
  '[overflow-wrap:anywhere]',
].join(' ')

export const RECORD_BODY = 'mx-0 px-4 py-4 sm:px-6 sm:py-5'

/** Pinned under the body; one wrapping row whose buttons share a phone's width. */
export const RECORD_FOOTER = [
  'flex-row flex-wrap items-center justify-end border-t border-border bg-background px-4 pt-3 sm:px-6',
  'pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:pb-3',
  'max-sm:[&>*]:grow',
].join(' ')

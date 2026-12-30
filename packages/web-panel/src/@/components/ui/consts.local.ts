/** A thin, theme-coloured scrollbar for a dialog's scrolling regions. */
export const THIN_SCROLLBAR = [
  '[scrollbar-width:thin] [scrollbar-color:var(--color-border)_transparent]',
  '[&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-track]:bg-transparent',
  '[&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-border',
].join(' ')

/**
 * A bare native checkbox or radio button anywhere inside: 16px, never squeezed by the text beside it. The
 * `:where()` weighs nothing, so any class on the control itself still wins.
 */
export const BARE_CHECKS = [
  '[:where(&_input:is([type=checkbox],[type=radio]))]:size-4',
  '[:where(&_input:is([type=checkbox],[type=radio]))]:min-w-4',
  '[:where(&_input:is([type=checkbox],[type=radio]))]:shrink-0',
  '[:where(&_input:is([type=checkbox],[type=radio]))]:accent-primary',
].join(' ')

/** Buttons and button-like links inside a dialog footer: 44px tall on a coarse pointer or below 768px. */
export const TOUCH_BUTTONS = 'max-md:[&_:is(button,a)]:min-h-11 pointer-coarse:[&_:is(button,a)]:min-h-11'

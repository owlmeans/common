/** A thin, theme-coloured scrollbar for a dialog's scrolling regions. */
export const THIN_SCROLLBAR = [
  '[scrollbar-width:thin] [scrollbar-color:var(--color-border)_transparent]',
  '[&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-track]:bg-transparent',
  '[&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-border',
].join(' ')

/** Buttons and button-like links inside a dialog footer: 44px tall on a coarse pointer or below 768px. */
export const TOUCH_BUTTONS = 'max-md:[&_:is(button,a)]:min-h-11 pointer-coarse:[&_:is(button,a)]:min-h-11'

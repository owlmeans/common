import type { DragTextKey } from './types.local.js'

/** The lib-tier i18n resource of the parts (`i18nHelper.addI18nLib(lng, 'dnd', …)`). */
export const DND_I18N_RESOURCE = 'dnd'

/** What the parts say without an i18n instance, and for a key a bundle lacks. */
export const DND_TEXT_EN: Record<DragTextKey, string> = {
  move: 'Move {{item}}',
  up: 'Up',
  down: 'Down',
  nowhere: 'There is no other place to move it to.',
}

export const DRAG_AREA = '[data-drag-area]'
export const DROP_LIST = '[data-drop-list]'
export const DRAG_ITEM = '[data-drag-item]'
export const DRAG_HANDLE = '[data-drag-handle]'

/** Where a pointer going down never starts a drag: what a person types into, slides or selects in. */
export const DRAG_EXEMPT = 'input, textarea, select, [contenteditable]:not([contenteditable="false"]), [role="slider"], [data-no-drag]'

/** How far the pointer travels before a press becomes a drag. */
export const DRAG_THRESHOLD_PX = 6

/** How a drag listens: before the page, and allowed to take a finger's movement from the browser. */
export const CLAIMING = { capture: true, passive: false } as const satisfies AddEventListenerOptions

/** How near an edge of a scrolled box the pointer makes it scroll, and by how much a frame at most. */
export const SCROLL_EDGE_PX = 48
export const SCROLL_STEP_PX = 14

/** The list: one box, its items under its header; ringed while the carried item may be let go there. */
export const LIST_BOX = [
  'relative flex min-w-0 flex-col gap-3 rounded-xl border border-border bg-muted/40 p-3 transition-shadow',
  'data-[drop-over]:border-primary data-[drop-over]:ring-2 data-[drop-over]:ring-primary/60',
  'data-[drop-refused]:opacity-50',
].join(' ')

/** The items, and in the same place the words of an empty list. */
export const LIST_BODY = 'grid min-w-0 flex-1 *:col-start-1 *:row-start-1'

export const LIST_EMPTY = 'pointer-events-none min-w-0'

/** Never without a height: an empty list is a target too. */
export const LIST_ITEMS = 'm-0 flex min-h-16 min-w-0 list-none flex-col gap-2 p-0'

/** The place a carried item would take, in the middle of the gap above an item or under the last one. */
export const PLACE_LINE = 'pointer-events-none absolute inset-x-0 h-0.5 rounded-full bg-primary'

/** The handle stands at the first line of what a card says, and in the middle of a title that is a control: under a finger that is 44px high. */
export const ITEM_BOX = [
  'relative flex min-w-0 items-start gap-1 rounded-lg border border-border bg-card p-3 text-card-foreground shadow-xs',
  'data-[movable]:cursor-grab data-[movable]:select-none data-[dragging]:opacity-40 data-[moving]:opacity-60',
  'has-[>div>:is(button,a):only-child]:items-center',
].join(' ')

export const ITEM_BODY = 'min-w-0 flex-1 [overflow-wrap:anywhere]'

/**
 * 32px beside a mouse, 44px under a finger, and no taller to its neighbours than a line of text; only here does a touch drag,
 * so the page still scrolls from the card.
 */
export const HANDLE = [
  '-my-1.5 -mr-1.5 inline-flex size-8 shrink-0 cursor-grab touch-none items-center justify-center rounded-md border-0 bg-transparent p-0',
  'text-muted-foreground outline-none hover:bg-accent hover:text-accent-foreground',
  'focus-visible:ring-2 focus-visible:ring-ring aria-disabled:cursor-progress',
  'max-md:-my-3 max-md:-mr-3 max-md:size-11 pointer-coarse:-my-3 pointer-coarse:-mr-3 pointer-coarse:size-11',
].join(' ')

export const MENU = 'flex max-h-(--radix-popover-content-available-height) w-56 flex-col overflow-y-auto p-1'

export const MENU_ITEM = [
  'flex min-h-9 w-full cursor-pointer items-center rounded-sm border-0 bg-transparent px-2.5 py-1.5 text-left text-sm text-popover-foreground outline-none',
  'hover:bg-accent hover:text-accent-foreground focus:bg-accent focus:text-accent-foreground max-md:min-h-11 pointer-coarse:min-h-11',
].join(' ')

/** The carried picture, over everything and under no pointer. */
export const GHOST_STYLE = {
  position: 'fixed', left: '0', top: '0', margin: '0', zIndex: '2147483647', pointerEvents: 'none', opacity: '0.95',
  listStyle: 'none', boxShadow: '0 12px 28px rgb(0 0 0 / 0.25)',
} as const satisfies Partial<CSSStyleDeclaration>

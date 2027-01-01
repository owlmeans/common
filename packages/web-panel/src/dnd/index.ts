/**
 * `@owlmeans/web-panel/dnd` — records a person moves between lists (the columns of a board, the days of a
 * plan) or within one: `DragArea` around it all, a `DropList` per list, a `DragItem` per record. Every move
 * can be made by dragging AND by plain presses — the item's Move button opens the places it can go to — and
 * both call the one `onMove`. Not re-exported by the package root.
 */

export * from '../components/dnd/index.js'

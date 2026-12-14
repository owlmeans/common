/**
 * A line of an AI-mode aria snapshot: `- role "name" [attr] [ref=eN]: text`, the key quoted when it
 * carries YAML punctuation. An unnamed element's role is followed by an attribute, a colon or nothing.
 */
export const SNAPSHOT_LINE = /^\s*- '?([a-z]+)(.*)$/

/**
 * The mark of an `aria-hidden` subtree — the page behind an open modal dialog. Its elements are outside
 * the accessibility tree, so they carry no accessible name and are never counted as unnamed.
 */
export const SNAPSHOT_HIDDEN = /\[aria-hidden(?:=true)?\]/

/** The ref mark of a snapshot line. */
export const SNAPSHOT_REF = /\[ref=([a-z0-9]+)\]/

/** A function's source given to `evaluate` (called without arguments) rather than an expression. */
export const FUNCTION_SOURCE = /^\s*(?:async\s+)?(?:function\b|\([^)]*\)\s*=>|[A-Za-z_$][\w$]*\s*=>)/

/** A screenshot name's characters; anything else becomes `-`. */
export const SCREENSHOT_NAME_UNSAFE = /[^A-Za-z0-9._-]+/g

/**
 * How long a click or a key press waits for a tab it may have opened: a link's new tab is created a
 * moment after the click returns (a script's `window.open`, during it).
 */
export const TAB_GRACE_MS = 250

/** Files one `upload` chooses at most. */
export const UPLOAD_MAX_FILES = 20

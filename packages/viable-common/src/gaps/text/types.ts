import type { Gap } from '../types.js'

/** A gap with the gaps it caused. */
export interface GapGroup {
  root: Gap
  /** The gaps whose `cause.root` names it, in document order. */
  children: Gap[]
}

/**
 * The texts a person reads a gap by. Every gap says what it is, what produced it, what would close it and what is known
 * — also one stored before these fields, or by a producer that had nothing to say. Pure; the texts are plain English
 * and hold only what the gap itself records.
 */
export interface GapTextHelper {
  /**
   * The gap with each of `title`, `cause`, `proposedFix` and `note` it lacks (absent, or a blank text) filled from its
   * kind, evidence, criterion, requirement and owner; a gap with nothing else recorded is told by its note. What it has
   * is never changed, and of a gap a person edited (`edited`) only the title and the cause are filled: its fix and its
   * note stay as the person left them, blank included.
   *
   * The note it fills in says the state the gap is in, never the evidence or its address again. A stored note that was
   * filled in — such a sentence — is said anew by the gap's present status, and one that opens with the file of a check's
   * record is read without that file. Both only in what is returned: the gap handed in is never changed.
   *
   * The result is for reading, and for a gap the ENGINE writes. A person's own gap is never stored with a filled note or
   * fix: `gapInductionHelper` reads exactly those two as the person's words.
   */
  complete: (gap: Gap) => Gap
  /** A person rewrote the gap's proposed fix or note (`editedBy`): the engine writes neither again. */
  edited: (gap: Gap) => boolean
  /** The gap's title, its own or the one `complete` gives it. */
  titleOf: (gap: Gap) => string
  /**
   * The gaps as a list shows them: the roots in document order, each with its children. A child is a gap whose
   * `cause.root` names a root; one whose root is missing, is itself a child, or is reached in a circle stands as a root.
   * Every gap stands exactly once.
   */
  groups: (gaps: readonly Gap[]) => GapGroup[]
}

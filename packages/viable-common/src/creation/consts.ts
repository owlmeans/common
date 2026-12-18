import { UserStoryKind } from '../ba/consts.js'
import type { CreationDraftKind } from './types.js'

/**
 * How a new project is planned: as user stories, each its own card (`stories`), or as one monolithic
 * spec whose flows and criteria live in its `acceptance` document, split by app into sub-specs
 * (`monolith`). A wire value: never renamed.
 */
export enum CreationMode {
  Stories = 'stories',
  Monolith = 'monolith',
}

/** The shape version of a stored `creation-plan` document. */
export const CREATION_PLAN_VERSION = 1

/** A draft's reference before it has a card: `D<n>` — what a grouping names until confirm files the cards. */
export const CREATION_DRAFT_REF_PATTERN = '^D[0-9]+$'

/** Every {@link CreationDraftKind}, for a schema's `enum`. */
export const CREATION_DRAFT_KINDS: readonly CreationDraftKind[] = Object.freeze([...Object.values(UserStoryKind), 'suggested'])

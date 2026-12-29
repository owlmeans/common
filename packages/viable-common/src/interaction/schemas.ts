import type { JSONSchemaType } from 'ajv'
import { ENGLISH_NAME_NOTE } from '../dev/consts.js'
import type { RecordComponentResponsibility, RecordInteractionPlan } from './types.js'

export const RecordComponentResponsibilitySchema: JSONSchemaType<RecordComponentResponsibility> = {
  type: 'object',
  properties: {
    component: { type: 'string', minLength: 1, description: 'The component\'s path' },
    entity: { type: 'string', minLength: 1, description: 'The entity it shows or changes' },
    roles: {
      type: 'array', description: 'One or more component roles',
      items: { type: 'string', enum: ['collection', 'detail', 'editor', 'owned-section', 'support'] },
    },
    capabilities: { type: 'array', items: { type: 'string', enum: ['create', 'read', 'update', 'delete', 'list', 'action'] } },
    scope: { type: 'string', minLength: 1, description: 'What this component does, not the whole story' },
    parentComponent: { type: 'string', nullable: true, description: 'The component it stands in, for an editor or an owned section' },
  },
  required: ['component', 'entity', 'roles', 'capabilities', 'scope'],
  additionalProperties: false,
}

export const RecordInteractionPlanSchema: JSONSchemaType<RecordInteractionPlan> = {
  type: 'object',
  properties: {
    entity: { type: 'string', minLength: 1, description: `Domain entity name copied from the supplied catalogue. ${ENGLISH_NAME_NOTE}` },
    label: { type: 'string', nullable: true, description: 'User-facing action label, in the language of the product\'s own texts' },
    storyHash: { type: 'string', nullable: true, description: 'Generator-owned narrative hash; leave unset' },
    ownerEntity: { type: 'string', nullable: true, description: `The owning domain entity, copied from the supplied catalogue. ${ENGLISH_NAME_NOTE}` },
    capabilities: {
      type: 'array', description: 'One or more distinct capabilities contributed by this change',
      items: { type: 'string', enum: ['create', 'read', 'update', 'delete', 'list', 'action'] },
    },
    placement: {
      type: 'string', enum: ['destination', 'contextual'],
      description: 'destination: has its own place in the menu; contextual: reached from the record it is about',
    },
    presentation: { type: 'string', enum: ['inline', 'dialog', 'sheet', 'route'], description: 'How it opens' },
    hostScreen: { type: 'string', nullable: true, description: `The host screen name, "{section}/{purpose}". ${ENGLISH_NAME_NOTE} (spaces and "/" allowed)` },
    hostKind: { type: 'string', nullable: true,
      anyOf: [{ enum: ['collection', 'record', 'singleton'] }, { type: 'null', nullable: true }],
      description: 'collection/singleton may be navigation destinations; record details are reached from their collection' },
    hostComponent: { type: 'string', nullable: true, description: 'Exact existing component source path to extend, when known' },
    selectionComponents: { type: 'array', nullable: true, items: { type: 'string' },
      description: 'Actual list, board or picker component paths whose primary record-open actions must enter the host' },
    componentResponsibilities: { type: 'array', nullable: true, items: RecordComponentResponsibilitySchema, description: 'Which component does what' },
    recordKey: { type: 'string', nullable: true, description: `camelCase identifier of the selected record. ${ENGLISH_NAME_NOTE}` },
    parentKey: { type: 'string', nullable: true, description: `camelCase identifier of the parent record. ${ENGLISH_NAME_NOTE}` },
    standaloneReason: { type: 'string', nullable: true, description: 'For a dependent record with a place of its own: the requirement that asks for it' },
  },
  required: ['entity', 'capabilities', 'placement', 'presentation'],
  additionalProperties: false,
}

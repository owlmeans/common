import type { JSONSchemaType } from 'ajv'
import {
  ACTION_SHEET_VERSION, ActionAuthentication, ActionDelivery, ActionExecution, ActionStateStore, ActionTrigger, AgentRole,
  DiagnosisVerdict, FIX_LEDGER_VERSION, FixResult, HANDOFF_VERSION, PermissionClass, PermissionScope,
} from './consts.js'
import type { ActionDecision, ActionSheet, FixAttempt, FixLedger, HandoffDocument, TouchMap } from './types.js'
import type { Handoff } from '../synapse/types.js'

const text = { type: 'string', minLength: 1 } as const
const prose = { type: 'string' } as const
const optional = { type: 'string', nullable: true } as const
const flag = { type: 'boolean', nullable: true } as const
const texts = { type: 'array', items: prose } as const
const optionalTexts = { type: 'array', items: text, nullable: true } as const

// Record-element schemas: hand-written and cast, optional keys nullable.
export const ActionDecisionSchema = {
  type: 'object',
  title: 'ActionDecision',
  properties: {
    action: { ...text, description: 'its name in this card, kebab-case: submit-order' },
    title: { ...text, description: 'what it does, for a person' },
    trigger: { type: 'string', enum: Object.values(ActionTrigger) },
    app: { ...optional, description: 'the app it is started from, by name' },
    area: { ...optional, description: 'the area it is started from, by key' },
    execution: { type: 'string', enum: Object.values(ActionExecution) },
    alias: { ...optional, description: 'the endpoint, socket or job that carries it' },
    method: { ...optional, description: 'the HTTP method of an endpoint' },
    path: { ...optional, description: 'the path of an endpoint' },
    reads: { ...optionalTexts, description: 'the KEYS of the entities it reads, and nothing else' },
    writes: { ...optionalTexts, description: 'the KEYS of the entities it changes, and nothing else' },
    state: {
      type: 'object',
      nullable: true,
      properties: {
        tracked: { type: 'boolean' },
        store: {
          type: 'string', enum: [...Object.values(ActionStateStore), null], nullable: true, description: 'where the state is kept',
        },
        retries: {
          type: 'object',
          nullable: true,
          properties: { max: { type: 'integer', minimum: 0 }, backoff: { ...optional, description: 'how the pauses grow' } },
          required: ['max'],
          additionalProperties: false,
        },
        idempotency: { ...optional, description: 'only where a repeated call does real harm: the key that makes it the same call' },
      },
      required: ['tracked'],
      additionalProperties: false,
    },
    delivery: { type: 'string', enum: Object.values(ActionDelivery) },
    security: {
      type: 'object',
      properties: {
        authentication: { type: 'string', enum: Object.values(ActionAuthentication) },
        guard: { ...optional, description: 'the guard of the route, by alias' },
        gate: {
          type: 'object',
          nullable: true,
          properties: {
            permission: { ...text, description: 'the permission kind it asks for' },
            defaultClass: { type: 'string', enum: Object.values(PermissionClass), description: 'who holds it when nobody was granted it' },
            scope: {
              type: 'string', enum: [...Object.values(PermissionScope), null], nullable: true, description: 'whose records it opens',
            },
          },
          required: ['permission', 'defaultClass'],
          additionalProperties: false,
        },
        tenanted: { ...flag, description: 'its records belong to an organization' },
        recordGrants: { ...flag, description: 'access is granted record by record' },
        notes: { ...optional, description: 'any rule of access the fields above do not say' },
      },
      required: ['authentication'],
      additionalProperties: false,
    },
    packages: { ...optionalTexts, description: 'the packages it is built with, by name' },
    pattern: { ...optional, description: 'the pattern it follows, and why where that is not obvious' },
  },
  required: ['action', 'title', 'trigger', 'execution', 'delivery', 'security'],
  additionalProperties: false,
} as unknown as JSONSchemaType<ActionDecision>

const touchItems = {
  type: 'array',
  items: {
    type: 'object',
    title: 'TouchItem',
    properties: {
      what: { ...text, description: 'one thing to do in this layer' },
      detail: { ...optional, description: 'names, shapes and rules the developer needs' },
      doneWhen: { ...text, description: 'what is true once this layer alone is done, and can be checked in it; what another layer adds is an item there' },
      files: { ...optionalTexts, description: 'the files it lands in, as paths of the project' },
    },
    required: ['what', 'doneWhen'],
    additionalProperties: false,
  },
} as const

const layers = <T extends string>(...names: T[]) =>
  Object.fromEntries(names.map(name => [name, touchItems])) as Record<T, typeof touchItems>

export const TouchMapSchema = {
  type: 'object',
  title: 'TouchMap',
  description: 'Where a design lands in the code, layer by layer; an empty list is a layer the card does not touch',
  properties: {
    common: { ...touchItems, description: 'shared types, validation schemas, entrypoint protocols, translations' },
    backend: {
      type: 'object',
      description: 'what every app of the project shares on the server',
      properties: layers('datalayer', 'model', 'service'),
      required: ['datalayer', 'model', 'service'],
      additionalProperties: false,
    },
    apps: {
      type: 'array',
      description: 'one entry per app the card touches',
      items: {
        type: 'object',
        properties: {
          app: { ...text, description: 'an app of the project, or a part of it that serves none, by its name' },
          ...layers('endpoints', 'security', 'state', 'interaction', 'screens', 'navigation', 'components', 'transitions'),
        },
        required: ['app', 'endpoints', 'security', 'state', 'interaction', 'screens', 'navigation', 'components', 'transitions'],
        additionalProperties: false,
      },
    },
    packages: {
      type: 'array',
      description: 'packages the project does not have yet',
      items: {
        type: 'object',
        properties: {
          name: text, area: { ...text, description: 'common, backend, api, worker or web' },
          why: { ...prose, description: 'what it is needed for that the project cannot do already' },
        },
        required: ['name', 'area', 'why'],
        additionalProperties: false,
      },
    },
  },
  required: ['common', 'backend', 'apps', 'packages'],
  additionalProperties: false,
} as unknown as JSONSchemaType<TouchMap>

/** The `actions` slot's body. */
export const ActionSheetSchema = {
  type: 'object',
  title: 'ActionSheet',
  description: 'Every action a card needs: where it runs, how its state and result are handled, who may do it',
  properties: {
    version: { type: 'integer', const: ACTION_SHEET_VERSION },
    actions: { type: 'array', items: ActionDecisionSchema },
    notes: { type: 'array', items: prose, nullable: true, description: 'what holds for all of them' },
    touch: { ...TouchMapSchema, nullable: true },
  },
  required: ['version', 'actions'],
  additionalProperties: false,
} as unknown as JSONSchemaType<ActionSheet>

export const FixAttemptSchema = {
  type: 'object',
  title: 'FixAttempt',
  properties: {
    n: { type: 'integer', minimum: 1 },
    cycle: { type: 'integer', minimum: 1 },
    at: text,
    test: text,
    signature: text,
    failure: prose,
    verdict: { type: 'string', enum: Object.values(DiagnosisVerdict) },
    diagnosis: prose,
    change: {
      type: 'object',
      nullable: true,
      properties: { files: texts, summary: prose },
      required: ['files', 'summary'],
      additionalProperties: false,
    },
    result: { type: 'string', enum: [...Object.values(FixResult), null], nullable: true },
  },
  required: ['n', 'cycle', 'at', 'test', 'signature', 'failure', 'verdict', 'diagnosis'],
  additionalProperties: false,
} as unknown as JSONSchemaType<FixAttempt>

/** The `fix-ledger` slot's body. */
export const FixLedgerSchema = {
  type: 'object',
  title: 'FixLedger',
  properties: {
    version: { type: 'integer', const: FIX_LEDGER_VERSION },
    attempts: { type: 'array', items: FixAttemptSchema },
  },
  required: ['version', 'attempts'],
  additionalProperties: false,
} as unknown as JSONSchemaType<FixLedger>

export const HandoffSchema = {
  type: 'object',
  title: 'Handoff',
  description: 'What this step tells the ones after it — facts with their sources, decisions with their reasons',
  properties: {
    did: texts,
    decisions: {
      type: 'array',
      items: {
        type: 'object',
        properties: { what: text, why: prose, assumed: flag },
        required: ['what', 'why'],
        additionalProperties: false,
      },
    },
    deviations: texts,
    files: texts,
    open: texts,
    sources: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          kind: { type: 'string', enum: ['file', 'record', 'document', 'web', 'test', 'command', 'person'] },
          ref: text,
        },
        required: ['kind', 'ref'],
        additionalProperties: false,
      },
    },
  },
  required: ['did', 'decisions', 'deviations', 'files', 'open', 'sources'],
  additionalProperties: false,
} as unknown as JSONSchemaType<Handoff>

/** The `handoff` slot's body. */
export const HandoffDocumentSchema = {
  type: 'object',
  title: 'HandoffDocument',
  properties: {
    version: { type: 'integer', const: HANDOFF_VERSION },
    runId: text,
    steps: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          step: text,
          role: { type: 'string', enum: Object.values(AgentRole) },
          app: optional,
          at: text,
          handoff: HandoffSchema,
        },
        required: ['step', 'role', 'at', 'handoff'],
        additionalProperties: false,
      },
    },
  },
  required: ['version', 'runId', 'steps'],
  additionalProperties: false,
} as unknown as JSONSchemaType<HandoffDocument>

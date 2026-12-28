import type { JSONSchemaType } from 'ajv'
import { BotKitAction } from '../stack/consts.js'
import { RecordInteractionPlanSchema } from '../interaction/schemas.js'

import { AREA_KEY_MAX, AREA_KEY_PATTERN } from '../areas/consts.js'
import { ENGLISH_NAME_NOTE } from '../dev/consts.js'
import { StatedRequirementSchema } from '../ba/schemas.js'
import { CapabilityGrantKey } from '../stack/consts.js'
import {
  WORKCARD_ACTION_METHODS, WORKCARD_ACTION_MODELS, WORKCARD_BOT_TRIGGERS, WORKCARD_LEARNED_MAX, WORKCARD_LEARNED_TEXT_MAX, WorkcardActor,
  WorkcardAgentKind, WorkcardLearnedKind,
} from './consts.js'
import { JOB_TRIGGER_TYPE, JobTriggerOn } from './trigger/consts.js'
import {
  WORKCARD_CAPABILITY_KINDS, WORKCARD_CAPABILITY_SIDES, WORKCARD_CAPABILITY_SOURCES, WORKCARD_CAPABILITY_STATUSES,
} from './capabilities/consts.js'
import type { WorkcardDesignCapabilities } from './capabilities/types.js'
import { CRON_SHAPE } from './schedule/consts.js'
import { FlowContractSchema } from './flow/schemas.js'
import type { WorkcardDesign, RuntimeDecision } from './types.js'

/**
 * The design shape, validated where the shape is DEFINED.
 *
 * A record store that carried a strict `$jsonSchema` over this would have to be edited in another
 * repository every time this library added a field - which is exactly how a slot-metadata field
 * once reached the wire, missed the schema, and took out every newly provisioned slot with the
 * spec still green. So the payload is stored as JSON text and validated with THIS, by the store,
 * before the write.
 *
 * `additionalProperties: false` at every level, so a field the library dropped cannot survive in
 * an old revision and be silently read back by code that no longer knows what it meant.
 */

const specs = {
  type: 'object',
  properties: {
    ux: { type: 'string' },
    ui: { type: 'string' },
  },
  required: ['ux', 'ui'],
  additionalProperties: false,
} as const

const transition = {
  type: 'object',
  properties: {
    from: { type: 'string' },
    to: { type: 'string' },
    initiator: { type: 'string' },
    action: { type: 'string' },
    type: { type: 'string' },
  },
  required: ['from', 'to', 'initiator', 'action', 'type'],
  additionalProperties: false,
} as const

const capabilitySide = { type: 'string', enum: [...WORKCARD_CAPABILITY_SIDES] } as const

/**
 * A design's `capabilities` block — what the card needs beyond its blueprint and how each need is met.
 * A record-element schema: no count bound (`WORKCARD_CAPABILITY_NEEDS_MAX` is clamped by code), every
 * optional key nullable with its type, every nullable enum listing `null`.
 */
export const WorkcardDesignCapabilitiesSchema: JSONSchemaType<WorkcardDesignCapabilities> = {
  type: 'object',
  properties: {
    needs: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          key: { type: 'string', minLength: 1 },
          kind: { type: 'string', enum: [...WORKCARD_CAPABILITY_KINDS] },
          quote: { type: 'string' },
          purpose: { type: 'string' },
          side: capabilitySide,
          system: { type: 'string', nullable: true },
          units: { type: 'array', items: { type: 'string' }, nullable: true },
          hops: { type: 'array', items: { type: 'string' }, nullable: true },
          criteria: { type: 'array', items: { type: 'string' }, nullable: true },
        },
        required: ['key', 'kind', 'quote', 'purpose', 'side'],
        additionalProperties: false,
      },
    },
    grants: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          need: { type: 'string', minLength: 1 },
          source: { type: 'string', enum: [...WORKCARD_CAPABILITY_SOURCES] },
          capability: { type: 'string', enum: [...Object.values(CapabilityGrantKey), null], nullable: true },
          packages: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                name: { type: 'string', minLength: 1 },
                version: { type: 'string', nullable: true },
                range: { type: 'string', nullable: true },
                side: capabilitySide,
                skill: { type: 'string', nullable: true },
              },
              required: ['name', 'side'],
              additionalProperties: false,
            },
          },
          status: { type: 'string', enum: [...WORKCARD_CAPABILITY_STATUSES] },
          reason: { type: 'string', nullable: true },
        },
        required: ['need', 'source', 'packages', 'status'],
        additionalProperties: false,
      },
    },
  },
  required: ['needs', 'grants'],
  additionalProperties: false,
} as unknown as JSONSchemaType<WorkcardDesignCapabilities>

export const WorkcardDesignSchema: JSONSchemaType<WorkcardDesign> = {
  type: 'object',
  title: 'StoryDesign',
  description: 'Everything a user story will be, decided before any of it is written',
  properties: {
    interaction: { ...RecordInteractionPlanSchema, nullable: true },
    version: { type: 'integer', minimum: 1 },
    code: { type: 'string' },
    narrative: { type: 'string' },
    // The area's KEY: a design stored with one of the four standard kinds (`'user'`) reads unchanged.
    area: { type: 'string', minLength: 1, maxLength: AREA_KEY_MAX, pattern: AREA_KEY_PATTERN.source },
    areas: { type: 'array', items: { type: 'string' }, nullable: true },
    reserved: {
      type: 'object',
      properties: {
        section: { type: 'string', nullable: true },
        screen: { type: 'string', nullable: true },
      },
      required: [],
      additionalProperties: false,
    },
    entities: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          description: { type: 'string' },
          dir: { type: 'string' },
        },
        required: ['name', 'description', 'dir'],
        additionalProperties: false,
      },
    },
    screens: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          definition: { type: 'string' },
          path: { type: 'string' },
          alias: { type: 'string' },
          url: { type: 'string' },
          parent: { type: 'string' },
          section: { type: 'string', nullable: true },
          adopted: { type: 'boolean' },
          specs,
          components: { type: 'array', items: { type: 'string' } },
          composition: {
            type: 'object',
            nullable: true,
            properties: {
              kind: { type: 'string', enum: ['page', 'tabs'] },
              tabs: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    id: { type: 'string' },
                    label: { type: 'string' },
                    components: { type: 'array', items: { type: 'string' } },
                  },
                  required: ['id', 'label', 'components'],
                  additionalProperties: false,
                },
              },
              shared: { type: 'array', items: { type: 'string' } },
              weights: {
                type: 'object',
                additionalProperties: { type: 'string', enum: ['complex', 'form', 'display'] },
                required: [],
              },
            },
            required: ['kind', 'tabs', 'shared', 'weights'],
            additionalProperties: false,
          },
          area: { type: 'string', nullable: true },
          units: { type: 'array', items: { type: 'string' }, nullable: true },
        },
        required: [
          'name', 'definition', 'path', 'alias', 'url', 'parent', 'adopted', 'specs', 'components',
        ],
        additionalProperties: false,
      },
    },
    components: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          definition: { type: 'string' },
          path: { type: 'string' },
          viewModelPath: { type: 'string' },
          adopted: { type: 'boolean' },
          screen: { type: 'string' },
          entities: { type: 'array', items: { type: 'string' } },
          specs,
          app: { type: 'string', nullable: true },
          units: { type: 'array', items: { type: 'string' }, nullable: true },
        },
        required: [
          'name', 'definition', 'path', 'viewModelPath', 'adopted', 'screen', 'entities', 'specs',
        ],
        additionalProperties: false,
      },
    },
    types: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          path: { type: 'string' },
          entity: { type: 'string' },
          purpose: { type: 'string' },
          components: { type: 'array', items: { type: 'string' } },
          units: { type: 'array', items: { type: 'string' }, nullable: true },
          // What the story adds to the shared type; optional, so every older design stays valid.
          attributes: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                name: { type: 'string' },
                type: { type: 'string' },
                mandatory: { type: 'boolean', nullable: true },
                note: { type: 'string', nullable: true },
              },
              required: ['name', 'type'],
              additionalProperties: false,
            },
            nullable: true,
          },
        },
        required: ['path', 'entity', 'purpose', 'components'],
        additionalProperties: false,
      },
    },
    resources: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          path: { type: 'string' },
          entity: { type: 'string' },
          type: { type: 'string' },
          alias: { type: 'string' },
          purpose: { type: 'string' },
          units: { type: 'array', items: { type: 'string' }, nullable: true },
        },
        required: ['path', 'entity', 'type', 'alias', 'purpose'],
        additionalProperties: false,
      },
    },
    models: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          path: { type: 'string' },
          entities: { type: 'array', items: { type: 'string' } },
          solution: { type: 'string', nullable: true },
          part: { type: 'string', nullable: true },
          units: { type: 'array', items: { type: 'string' }, nullable: true },
        },
        required: ['path', 'entities'],
        additionalProperties: false,
      },
    },
    api: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          path: { type: 'string' },
          entity: { type: 'string' },
          type: { type: 'string' },
          model: { type: 'string' },
          operations: { type: 'array', items: { type: 'string', enum: ['list', 'get', 'create', 'update', 'remove'] }, nullable: true },
          endpoints: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                alias: { type: 'string' },
                method: { type: 'string' },
                path: { type: 'string' },
                purpose: { type: 'string' },
              },
              required: ['alias', 'method', 'path', 'purpose'],
              additionalProperties: false,
            },
          },
          app: { type: 'string', nullable: true },
          units: { type: 'array', items: { type: 'string' }, nullable: true },
          // Optional: every group designed before actions existed, and every CRUDL-only group, carries none.
          actions: {
            type: 'array',
            nullable: true,
            items: {
              type: 'object',
              properties: {
                name: { type: 'string', minLength: 1 },
                purpose: { type: 'string' },
                method: { type: 'string', enum: [...WORKCARD_ACTION_METHODS, null], nullable: true },
                input: { type: 'string', nullable: true },
                output: { type: 'string', nullable: true },
                model: { type: 'string', enum: [...WORKCARD_ACTION_MODELS, null], nullable: true },
                need: { type: 'string', nullable: true },
              },
              required: ['name', 'purpose'],
              additionalProperties: false,
            },
          },
        },
        required: ['path', 'entity', 'type', 'model', 'endpoints'],
        additionalProperties: false,
      },
    },
    stores: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          path: { type: 'string' },
          entity: { type: 'string' },
          type: { type: 'string' },
          api: { type: 'string' },
          app: { type: 'string', nullable: true },
          units: { type: 'array', items: { type: 'string' }, nullable: true },
        },
        required: ['path', 'entity', 'type', 'api'],
        additionalProperties: false,
      },
    },
    transitions: { type: 'array', items: transition },
    access: {
      type: 'object',
      properties: {
        // Keyed by entrypoint ALIAS, and the aliases come back from a model matched against
        // generated code - so the keys cannot be enumerated here, only their shape.
        list: { type: 'object', additionalProperties: true, required: [] },
        resolvedAt: { type: 'object', additionalProperties: { type: 'string' }, required: [] },
      },
      required: ['list', 'resolvedAt'],
      additionalProperties: false,
    },
    // Optional: a design written before the gate existed carries none, and every reader takes
    // "absent" as "none of it" — which is both the safe answer and the true one.
    runtime: {
      type: 'object',
      nullable: true,
      properties: {
        actor: { type: 'string', enum: Object.values(WorkcardActor) },
        worker: { type: 'boolean' },
        kv: { type: 'boolean' },
        feedback: { type: 'string', nullable: true },
        jobs: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              queue: { type: 'string' },
              name: { type: 'string' },
              path: { type: 'string' },
              purpose: { type: 'string' },
              reason: { type: 'string' },
              idempotency: { type: 'string' },
              // Optional: a job an endpoint enqueues carries none; one the broker runs on its own does.
              schedule: {
                type: 'object',
                nullable: true,
                properties: {
                  cron: { type: 'string', nullable: true, pattern: CRON_SHAPE },
                  every: { type: 'integer', nullable: true, minimum: 1 },
                  tz: { type: 'string', nullable: true, minLength: 1 },
                  immediately: { type: 'boolean', nullable: true },
                },
                required: [],
                additionalProperties: false,
                // Exactly one of the two, a time zone with a cron pattern only — the queue's own rules
                // (`jobScheduleHelper.problemsOf` checks the values). Under `if` so `null` passes.
                if: { type: 'object' },
                then: {
                  oneOf: [
                    { required: ['cron', 'tz'], not: { required: ['every'] } },
                    { required: ['every'], not: { anyOf: [{ required: ['cron'] }, { required: ['tz'] }] } },
                  ],
                },
              },
              // Optional: a job a committed record write starts carries one (`jobTriggerHelper.triggerOf` checks the values).
              trigger: {
                type: 'object',
                nullable: true,
                properties: {
                  type: { type: 'string', pattern: JOB_TRIGGER_TYPE.source },
                  on: { type: 'string', enum: Object.values(JobTriggerOn) },
                  status: { type: 'string', nullable: true, minLength: 1 },
                },
                required: ['type', 'on'],
                additionalProperties: false,
              },
              worker: { type: 'string', nullable: true },
              units: { type: 'array', items: { type: 'string' }, nullable: true },
            },
            required: ['queue', 'name', 'path', 'purpose', 'reason', 'idempotency'],
            additionalProperties: false,
          },
        },
        agents: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              alias: { type: 'string' },
              path: { type: 'string' },
              purpose: { type: 'string' },
              kind: { type: 'string', enum: Object.values(WorkcardAgentKind) },
              job: { type: 'string', nullable: true },
              units: { type: 'array', items: { type: 'string' }, nullable: true },
            },
            required: ['alias', 'path', 'purpose', 'kind'],
            additionalProperties: false,
          },
        },
        // Optional: a design written before bots, and a story that reacts to no message, carry none.
        bot: {
          type: 'object',
          nullable: true,
          properties: {
            handlers: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  name: { type: 'string', minLength: 1 },
                  purpose: { type: 'string' },
                  trigger: { type: 'string', enum: WORKCARD_BOT_TRIGGERS },
                  command: { type: 'string', nullable: true },
                  actions: { type: 'array', items: { type: 'string', enum: Object.values(BotKitAction) } },
                  agent: { type: 'string', nullable: true },
                  records: { type: 'array', items: { type: 'string' }, nullable: true },
                },
                required: ['name', 'purpose', 'trigger', 'actions'],
                additionalProperties: false,
              },
            },
          },
          required: ['handlers'],
          additionalProperties: false,
        },
      },
      required: ['actor', 'worker', 'kv', 'jobs', 'agents'],
      additionalProperties: false,
    },
    // Optional: a design written before the capability step carries none — nothing beyond the blueprint.
    capabilities: { ...WorkcardDesignCapabilitiesSchema, nullable: true },
    // Optional: a story without stated requirements carries none.
    requirements: { type: 'array', items: StatedRequirementSchema, nullable: true },
    // Optional: only a run design that builds several user stories together carries its units.
    units: {
      type: 'array',
      nullable: true,
      items: {
        type: 'object',
        properties: {
          code: { type: 'string', minLength: 1 },
          cardId: { type: 'string' },
          narrative: { type: 'string' },
          area: { type: 'string', minLength: 1, maxLength: AREA_KEY_MAX, pattern: AREA_KEY_PATTERN.source },
          areas: { type: 'array', items: { type: 'string' }, nullable: true },
          reserved: {
            type: 'object',
            properties: {
              section: { type: 'string', nullable: true },
              screen: { type: 'string', nullable: true },
            },
            required: [],
            additionalProperties: false,
          },
          interaction: { ...RecordInteractionPlanSchema, nullable: true },
          requirements: { type: 'array', items: StatedRequirementSchema, nullable: true },
          transitions: { type: 'array', items: transition, nullable: true },
          landing: { type: 'boolean', nullable: true },
          dropped: { type: 'string', nullable: true },
        },
        required: ['code', 'cardId', 'narrative', 'area', 'reserved'],
        additionalProperties: false,
      },
    },
    // Optional: a design never developed (or written before alignment) carries none. `at` carries no `format`.
    learned: {
      type: 'array',
      nullable: true,
      maxItems: WORKCARD_LEARNED_MAX,
      items: {
        type: 'object',
        properties: {
          kind: { type: 'string', enum: Object.values(WorkcardLearnedKind) },
          text: { type: 'string', minLength: 1, maxLength: WORKCARD_LEARNED_TEXT_MAX },
          piece: { type: 'string', nullable: true, maxLength: 1024 },
          at: { type: 'string', nullable: true, maxLength: 32 },
        },
        required: ['kind', 'text'],
        additionalProperties: false,
      },
    },
    // Optional: a design written before the `flow` step carries no flow contract.
    flow: { ...FlowContractSchema, nullable: true },
    provenance: {
      type: 'object',
      properties: {
        designedAt: { type: 'string' },
        narrativeHash: { type: 'string' },
        projectHash: { type: 'string' },
        registryHash: { type: 'string' },
        requirementsHash: { type: 'string', nullable: true },
        blueprintsHash: { type: 'string', nullable: true },
        paths: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              path: { type: 'string' },
              hash: { type: 'string' },
            },
            required: ['path', 'hash'],
            additionalProperties: false,
          },
        },
      },
      required: ['designedAt', 'narrativeHash', 'projectHash', 'registryHash', 'paths'],
      additionalProperties: false,
    },
  },
  required: [
    'version', 'code', 'narrative', 'area', 'reserved', 'entities', 'screens', 'components',
    'types', 'resources', 'models', 'api', 'stores', 'transitions', 'access', 'provenance',
  ],
  additionalProperties: false,
} as unknown as JSONSchemaType<WorkcardDesign>

/**
 * What the runtime gate answers with.
 *
 * Deliberately NOT `WorkcardDesignRuntime`: the model is asked what the story NEEDS, and the derived
 * half — whether that adds up to a worker, whether an agent has a job to run in — is the helper's
 * to compute. A model asked for `worker: boolean` beside a job list can answer with the two
 * disagreeing, and there is no honest way to pick a winner.
 */
export const RuntimeDecisionSchema = {
  type: 'object',
  properties: {
    kv: {
      type: 'boolean',
      description: 'True only for data with an expiry, a lock, a counter or a fan-out, and a '
        + 'small bounded key set. Records the product owns and queries belong in Postgres.',
    },
    feedback: {
      type: 'string',
      description: 'Where a person sees the progress of this queued work — the screen or story '
        + 'that shows it. Empty when nothing is queued.',
    },
    jobs: {
      type: 'array',
      description: 'Empty for almost every story. One entry per unit of work that genuinely '
        + 'cannot run inside a request.',
      items: {
        type: 'object',
        properties: {
          queue: { type: 'string', description: `The queue name. Reuse one the project has. ${ENGLISH_NAME_NOTE}` },
          name: {
            type: 'string',
            description: 'What the job DOES, as `<entity>:<action>` — `contract:analyze`, '
              + '`report:build`. The alias, the route, the processor file name and the handler '
              + 'symbol are all derived from it, so give the action and not an identifier. ' + ENGLISH_NAME_NOTE,
          },
          path: { type: 'string', description: 'Ignored — the processor file is derived from the '
            + 'name, so the two can never disagree. Give the name and leave this empty.' },
          purpose: { type: 'string', description: 'What it does, in one sentence.' },
          reason: {
            type: 'string',
            description: 'WHICH of the listed reasons makes this impossible inside a request. '
              + 'Name the property; do not restate the story.',
          },
          idempotency: {
            type: 'string',
            description: 'Concretely how running it twice is safe. A worker can die mid-job.',
          },
        },
        required: ['queue', 'name', 'path', 'purpose', 'reason', 'idempotency'],
        additionalProperties: false,
      },
    },
    agents: {
      type: 'array',
      description: 'Empty unless the work is genuinely a language task the application performs.',
      items: {
        type: 'object',
        properties: {
          alias: { type: 'string', description: `lowerCamelCase alias in the app agent registry. ${ENGLISH_NAME_NOTE}` },
          path: { type: 'string', description: `Module file name, without a directory. ${ENGLISH_NAME_NOTE}` },
          purpose: { type: 'string' },
          kind: {
            type: 'string',
            enum: Object.values(WorkcardAgentKind),
            description: '`call` for one prompt and one answer — the default and almost '
              + 'always right; `pipeline` for steps this application names in advance; `agent` '
              + 'only when the number of steps cannot be predicted and tool choice is the '
              + "model's own judgement.",
          },
          job: {
            type: 'string',
            description: 'The `name` of the job that runs it, copied from the job list above. '
              + 'An agent never runs on the request path, so a job that calls a model must name '
              + 'the agent it runs and that agent must name the job back.',
          },
        },
        required: ['alias', 'path', 'purpose', 'kind', 'job'],
        additionalProperties: false,
      },
    },
  },
  required: ['kv', 'feedback', 'jobs', 'agents'],
  additionalProperties: false,
  // Structured-output schema rather than a validated record shape: AJV's `JSONSchemaType` would
  // demand `minItems` on every array to prove non-emptiness, and the whole point of these arrays
  // is that they are usually empty.
} as unknown as JSONSchemaType<RuntimeDecision>


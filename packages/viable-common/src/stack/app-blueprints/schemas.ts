import type { JSONSchemaType } from 'ajv'
import { APP_NAME_PATTERN, TARGET_APP_MAX_APPS } from '../../topology/apps/consts.js'
import { BOT_PLATFORM_ID_FORMAT, BOT_PLATFORMS_MAX } from '../consts.js'
import { APP_BLUEPRINTS_EXTRA_MAX, APP_BLUEPRINTS_SOURCES, APP_BLUEPRINTS_WHY_MAX } from './consts.js'
import type { AppBlueprintsEntry, BlueprintPick } from './types.js'

/** One pick — closed; the ids are checked against the deployed registry by the agent, never here. */
export const BlueprintPickSchema = {
  type: 'object',
  properties: {
    blueprint: { type: 'string', minLength: 1, maxLength: 64 },
    case: { type: 'string', minLength: 1, maxLength: 64, nullable: true },
    botPlatforms: {
      type: 'array',
      items: { type: 'string', pattern: BOT_PLATFORM_ID_FORMAT },
      minItems: 1,
      maxItems: BOT_PLATFORMS_MAX,
      uniqueItems: true,
      nullable: true,
    },
  },
  required: ['blueprint'],
  additionalProperties: false,
} as unknown as JSONSchemaType<BlueprintPick>

/**
 * A level's entries, on a card, in a preliminary record and on the wire. A LIST naming its apps, never a
 * map. No `format`: the browser's planning validator refuses it.
 */
export const AppBlueprintsSchema = {
  type: 'array',
  maxItems: TARGET_APP_MAX_APPS,
  items: {
    type: 'object',
    properties: {
      app: { type: 'string', pattern: APP_NAME_PATTERN.source },
      own: { ...BlueprintPickSchema, nullable: true },
      extra: { type: 'array', items: BlueprintPickSchema, maxItems: APP_BLUEPRINTS_EXTRA_MAX, nullable: true },
      by: { type: 'string', enum: [...APP_BLUEPRINTS_SOURCES] },
      why: { type: 'string', maxLength: APP_BLUEPRINTS_WHY_MAX, nullable: true },
      at: { type: 'string', minLength: 1, maxLength: 32, nullable: true },
    },
    required: ['app', 'by'],
    additionalProperties: false,
  },
} as unknown as JSONSchemaType<AppBlueprintsEntry[]>

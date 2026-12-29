import { RecordKind } from '@owlmeans/viable-common'

/** A record's kind as a tool takes it. */
export const RECORD_KIND_WORDS = [RecordKind.Entity, RecordKind.Screen, RecordKind.Layout, RecordKind.Test] as const

/** The lists a kind's record always holds. */
export const RECORD_LISTS: Readonly<Record<RecordKind, readonly string[]>> = Object.freeze({
  [RecordKind.Entity]: ['attributes', 'relations'],
  [RecordKind.Screen]: ['entities', 'actions', 'transitions'],
  [RecordKind.Layout]: ['regions'],
  [RecordKind.Test]: ['criteria'],
})

/** What a record of each kind says — the shape a save takes. */
export const RECORD_CONTENT = 'entity: name (as the code names the type), description, kind (record, value, view or adopted),'
  + ' attributes [{ name, type (string, text, integer, number, boolean, date, datetime, money, enum, reference, json, file,'
  + ' email, url), required, description?, list?, unique?, values? (of an enum), ref? (the key of the entity a reference'
  + ' points to), rules? { min?, max?, pattern?, format? }, sensitive?, computed? }], relations [{ to (an entity\'s key), kind'
  + ' (owns, references, contains), cardinality (one, many), description? }], lifecycle? [states].'
  + ' screen: title, app, area, purpose, behaviour, look?, layout? (a layout\'s key), route?, states?, entities [keys],'
  + ' actions [{ name, does }], transitions [{ on, to }], access?.'
  + ' layout: title, app, area?, pattern, regions [{ name, purpose }], navigation?, responsive?.'
  + ' test: title, level (integration or e2e), scenario (steps and what must be true), app?, criteria'
  + ' ["<card code>/<criterion id>"], covers { entities?, screens?, endpoints? }.'

export const RECORDS_UNSUPPORTED = 'This platform does not serve a project\'s records yet (it is older than them). card_design'
  + ' reads what one card decided, and read_file the documents of the project.'

export const CARD_FLOW_UNSUPPORTED = 'This platform does not tell a card\'s steps yet (it is older than this tool). card_status'
  + ' says where the card stands.'

/** A name no key can be spelled from. */
export const RECORD_UNNAMED = 'Nothing was written: the record needs a name (an entity) or a title (a screen, a layout, a test).'
  + ' Give a key as well when the name has no Latin letters.'

/** How many steps of one run are named before `+n more`. */
export const FLOW_STEPS_MAX = 24

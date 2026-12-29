import { PgErrorCode } from '../consts.js'

export const COMPARISON: Record<string, string> = {
  $eq: '=', $ne: '<>', $gt: '>', $gte: '>=', $lt: '<', $lte: '<='
}

/**
 * How a value of these column types is written. Postgres refuses the whole statement over a text of any other shape
 * (`22P02`), though the question has an answer: nothing stored there equals it.
 */
export const COLUMN_TEXT: Readonly<Record<string, RegExp>> = Object.freeze({
  uuid: /^\{?[0-9a-f]{4}(?:-?[0-9a-f]{4}){7}\}?$/i,
  integer: /^\s*[+-]?\d+\s*$/,
  bigint: /^\s*[+-]?\d+\s*$/,
})

/** A type cast as `pg_get_expr` / `pg_get_indexdef` print one: `::text`, `::character varying(64)[]`. */
export const CAST = /::(?:character varying|double precision|bit varying|timestamp with(?:out)? time zone|time with(?:out)? time zone|[a-z_][a-z0-9_]*)(?:\(\d+(?:\s*,\s*\d+)?\))?(?:\[\])?/g

/**
 * `pg_attribute` + `format_type` rather than `information_schema.columns`, because it
 * returns one canonical type string with the typmod already baked in
 * (`character varying(320)`). `information_schema` splits the same information across
 * four columns and reports every array as `ARRAY`, which no comparison can use.
 */
export const COLUMNS = `
  SELECT a.attname                            AS name,
         format_type(a.atttypid, a.atttypmod) AS type,
         a.attnotnull                         AS not_null,
         pg_get_expr(d.adbin, d.adrelid)      AS default_expr,
         a.attidentity                        AS identity,
         a.attgenerated                       AS generated,
         a.attnum                             AS ordinal
    FROM pg_attribute a
    LEFT JOIN pg_attrdef d ON d.adrelid = a.attrelid AND d.adnum = a.attnum
   WHERE a.attrelid = to_regclass($1) AND a.attnum > 0 AND NOT a.attisdropped
   ORDER BY a.attnum
`

export const INDEXES = `
  SELECT indexname AS name, indexdef AS definition
    FROM pg_indexes
   WHERE schemaname = $1 AND tablename = $2
`

export const CONSTRAINTS = `
  SELECT c.conname AS name, c.contype AS type, pg_get_constraintdef(c.oid) AS definition
    FROM pg_constraint c
   WHERE c.conrelid = to_regclass($1)
     AND c.contype <> 'n'
`

export const SAFE_IDENTIFIER = /^[A-Za-z_][A-Za-z0-9_$]*$/

/**
 * `{{ }}` / `{{self}}`      — the owning resource's qualified table
 * `{{alias}}`               — another registered postgres resource's qualified table
 * `{{alias.property}}`      — a qualified column of that resource
 * `{{#alias}}`              — the bare quoted table name, for `ON CONFLICT ON CONSTRAINT`
 * `{{#alias.property}}`     — the bare quoted column, for an `UPDATE … SET` target or `INSERT` columns
 * `{{$}}`                  — the owning resource's quoted schema
 *
 * Resource aliases in this codebase use `-` and `:` but never `.`, so `.` is unambiguous
 * as the column separator.
 */
export const PLACEHOLDER = /\{\{\s*([#$]?)([A-Za-z0-9_:-]*)(?:\.([A-Za-z0-9_]+))?\s*\}\}/g

/**
 * Codes that mean "the cast is legal, the data isn't": a `text` column holding `'a'` retyped to
 * `integer`, a value too wide for the new length, a number past the new range. Postgres refuses
 * each of these rather than truncating, and the remedy is the same one a refused cast needs — so
 * they are only read as a cast problem here, inside DDL. On the CRUD path the identical code means
 * a caller passed a bad value, which is a different bug with a different fix.
 */
export const CAST_DATA_CODES: string[] = [
  PgErrorCode.InvalidTextRepresentation,
  PgErrorCode.StringDataRightTruncation,
  PgErrorCode.NumericValueOutOfRange
]

/**
 * Column types an empty value is a valid literal of — the only ones a backfill fills with `''`
 * before `SET NOT NULL`. Any other type (`uuid`, `time`, `inet`, …) has no neutral value, and
 * Postgres folds the constant cast while planning, so `''::uuid` fails even on an empty table.
 */
export const EMPTY_LITERAL_TYPE = /^(?:text|citext|bytea|character varying(?:\(\d+\))?|character(?:\(\d+\))?)$/

/** Statements whose failure means rows lack a value for a column becoming `NOT NULL`. */
export const NOT_NULL_KINDS: string[] = ['backfill', 'set-not-null']

/** What the boot error tells a developer (or a coding agent) to do about a `NOT NULL` change. */
export const NOT_NULL_ADVICE = ' The column becomes NOT NULL while rows hold no value for it: keep it nullable,'
  + ' declare a `default`, or fill it and set NOT NULL in a `pre` migration so reconciliation observes no'
  + ' drift. `pg.using` converts a type and does not apply here.'

/** What the boot error tells a developer (or a coding agent) to do about a refused type change. */
export const CAST_ADVICE = ' Declare `pg: { using: \'<expr>\' }` on the property, or perform the change in a'
  + ' `pre` migration so reconciliation observes no drift.'

/** The largest `integer` column value; a schema `maximum` past it needs `bigint`. */
export const INT32_MAX = 2147483647

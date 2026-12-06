import { describe, expect, test } from 'bun:test'
import type { PoolClient } from 'pg'

import {
  makePgSyncHelper, PgErrorCode, PostgresCastRequired, PostgresNotNullRequired, pgSchemaHelper
} from '@owlmeans/postgres-resource'
import type { DdlPlan, DdlStatement } from '@owlmeans/postgres-resource'

const spec = pgSchemaHelper.schemaToTableSpec('job-comment', {
  type: 'object', properties: { id: { type: 'string' } },
} as never, 'app', 'job_comment', true)

/** A connection that refuses the statement containing `refuse` with the given SQLSTATE. */
const clientRefusing = (refuse: string, code: string): { client: PoolClient, sent: string[] } => {
  const sent: string[] = []
  const client = {
    query: async (sql: string) => {
      sent.push(sql)
      if (sql.includes(refuse)) throw Object.assign(new Error('refused'), { code, severity: 'ERROR' })

      return { rows: [] }
    },
  } as unknown as PoolClient

  return { client, sent }
}

const planOf = (...statements: DdlStatement[]): DdlPlan => ({ fresh: false, statements })

describe('@owlmeans/postgres-resource — reconciliation failures name the right remedy', () => {
  test('rows without a value under SET NOT NULL fail as not-null-required, never with the pg.using advice', async () => {
    const { client, sent } = clientRefusing('SET NOT NULL', PgErrorCode.NotNullViolation)
    const failure = await makePgSyncHelper(client).applyPlan(spec, planOf({
      kind: 'set-not-null', target: 'ref', sql: 'ALTER TABLE "app"."job_comment" ALTER COLUMN "ref" SET NOT NULL',
    })).catch(error => error)

    expect(failure).toBeInstanceOf(PostgresNotNullRequired)
    expect(failure.message).toContain('not-null-required')
    expect(failure.message).toContain('keep it nullable')
    expect(failure.message).not.toContain('pg: { using')
    expect(sent).toContain('ROLLBACK')
  })

  test('a refused backfill is a NOT NULL problem even when the code is a data code', async () => {
    const { client } = clientRefusing('UPDATE', PgErrorCode.InvalidTextRepresentation)
    const failure = await makePgSyncHelper(client).applyPlan(spec, planOf({
      kind: 'backfill', target: 'ref', sql: `UPDATE "app"."job_comment" SET "ref" = ''::uuid WHERE "ref" IS NULL`,
    })).catch(error => error)

    expect(failure).toBeInstanceOf(PostgresNotNullRequired)
    expect(failure).not.toBeInstanceOf(PostgresCastRequired)
  })

  test('a refused type change keeps the cast-required advice', async () => {
    const { client } = clientRefusing('TYPE uuid', PgErrorCode.InvalidTextRepresentation)
    const failure = await makePgSyncHelper(client).applyPlan(spec, planOf({
      kind: 'alter-type', target: 'ref', sql: 'ALTER TABLE "app"."job_comment" ALTER COLUMN "ref" TYPE uuid USING "ref"::uuid',
    })).catch(error => error)

    expect(failure).toBeInstanceOf(PostgresCastRequired)
    expect(failure.message).toContain('pg: { using')
  })
})

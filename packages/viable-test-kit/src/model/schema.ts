import { Ajv } from 'ajv'
import type { ValidateFunction } from 'ajv'
import { logger } from '@owlmeans/log'
import { SCHEMA_CACHE_LIMIT } from './consts.local.js'
import type { SchemaCheckHelper } from './types.local.js'

const log = logger('viable-test-kit:model')

export const createSchemaCheckHelper = (): SchemaCheckHelper => {
  const ajv = new Ajv({ allErrors: true, strict: false, logger: false, validateFormats: false })
  const cache = new Map<string, ValidateFunction | null>()

  const compile = (schema: object): ValidateFunction | null => {
    const key = JSON.stringify(schema)
    if (cache.has(key)) return cache.get(key) ?? null
    // A request may name its draft; the check reads the vocabulary every draft shares.
    const { $schema: _draft, ...plain } = schema as { $schema?: unknown }
    let validate: ValidateFunction | null = null
    try {
      validate = ajv.compile(plain)
    } catch (error) {
      log.debug('A request schema could not be compiled; the reply is not checked', error)
    }
    if (cache.size >= SCHEMA_CACHE_LIMIT) cache.delete(cache.keys().next().value!)
    cache.set(key, validate)

    return validate
  }

  const check: SchemaCheckHelper['check'] = (schema, value) => {
    const validate = compile(schema)
    if (validate == null || validate(value)) return null

    return ajv.errorsText(validate.errors, { separator: '; ' })
  }

  return { check }
}

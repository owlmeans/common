import { describe, expect, test } from 'bun:test'
import { checkJobAnswerHelper } from '../src/testing/answer.js'
import { CheckJobError, TestStackError } from '../src/testing/consts.js'
import * as barrel from '../src/index.js'

/** The executors' refusal prefix `<domain>:<code>: <reason>`, read once for every caller. */
describe('viable-common - testing answer', () => {
  test('the barrel exports the helper', () => {
    expect(barrel.checkJobAnswerHelper).toBe(checkJobAnswerHelper)
  })

  test('a refusal reads as its domain, its shared code and the reason', () => {
    expect(checkJobAnswerHelper.parse(`${CheckJobError.Busy}: another job holds the test ports`))
      .toEqual({ domain: 'check-job', code: 'busy', reason: 'another job holds the test ports' })
    expect(checkJobAnswerHelper.parse(`${TestStackError.Refused}: sources/api/package.json: lifecycle script`))
      .toEqual({ domain: 'test-stack', code: 'refused', reason: 'sources/api/package.json: lifecycle script' })
    expect(checkJobAnswerHelper.parse('browser:unavailable: no browser in this image'))
      .toEqual({ domain: 'browser', code: 'unavailable', reason: 'no browser in this image' })
  })

  test('a reason after a space, or none at all', () => {
    expect(checkJobAnswerHelper.parse('check-job:failed nothing written')).toEqual({ domain: 'check-job', code: 'failed', reason: 'nothing written' })
    expect(checkJobAnswerHelper.parse(CheckJobError.Unknown)).toEqual({ domain: 'check-job', code: 'unknown', reason: '' })
  })

  test('a text that does not start with the prefix is not a refusal', () => {
    expect(checkJobAnswerHelper.parse('Unknown command check-job-start')).toBeNull()
    expect(checkJobAnswerHelper.parse('check-job: busy')).toBeNull()
    expect(checkJobAnswerHelper.parse('Check-Job:busy: upper case')).toBeNull()
    expect(checkJobAnswerHelper.parse('')).toBeNull()
  })

  test('a code no executor declares is returned as written', () => {
    expect(checkJobAnswerHelper.parse('api:client:status:400')).toEqual({ domain: 'api', code: 'client', reason: 'status:400' })
  })

  test('every declared refusal shares its code across domains', () => {
    for (const key of Object.keys(CheckJobError) as Array<keyof typeof CheckJobError>) {
      const code = checkJobAnswerHelper.codeOf(CheckJobError[key])
      expect(code).toBe(checkJobAnswerHelper.codeOf(TestStackError[key]))
      expect(checkJobAnswerHelper.parse(`${CheckJobError[key]}: x`)?.code).toBe(code)
    }
    expect(checkJobAnswerHelper.codeOf(CheckJobError.Invalid)).toBe('invalid')
  })
})

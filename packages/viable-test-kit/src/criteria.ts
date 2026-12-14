import { criteriaTagHelper } from '@owlmeans/viable-common'
import type { TestCriteriaHelper } from './criteria/types.js'

export const createTestCriteriaHelper = (): TestCriteriaHelper => {
  const join = (title: string, tags: string[]): string => {
    if (tags.length === 0) throw new TypeError('a tagged test name needs at least one criterion')

    return [title.trim(), ...tags].filter(part => part !== '').join(' ')
  }

  const name: TestCriteriaHelper['name'] = (title, card, criteria) =>
    join(title, (typeof criteria === 'string' ? [criteria] : [...criteria]).map(criterion => criteriaTagHelper.tag(card, criterion)))

  const tagged: TestCriteriaHelper['tagged'] = (title, refs) => join(title, refs.map(ref => {
    const parts = criteriaTagHelper.parseRef(ref)
    if (parts == null) throw new TypeError(`"${ref}" is not a <card>/<criterion> ref`)

    return criteriaTagHelper.tag(parts.card, parts.criterion)
  }))

  return { name, tagged, refsOf: text => criteriaTagHelper.refsOf(text) }
}

export const testCriteriaHelper = createTestCriteriaHelper()

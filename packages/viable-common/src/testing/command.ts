import { TARGET_TEST_DIR } from '../integrity/consts.js'
import { criteriaTagHelper } from './tags.js'
import type { TestCommandHelper } from './command/types.js'

export const createTestCommandHelper = (): TestCommandHelper => {
  const scope: TestCommandHelper['scope'] = (level, app) => [TARGET_TEST_DIR, level, ...(app != null ? [app] : [])].join('/')

  const relativeIn: TestCommandHelper['relativeIn'] = file => {
    if (typeof file !== 'string' || file.trim() === '') return null
    const slashed = file.replace(/\\/g, '/')
    if (slashed.startsWith('/')) return null
    const parts: string[] = []
    for (const part of slashed.split('/')) {
      if (part === '' || part === '.') continue
      if (part !== '..') parts.push(part)
      else if (parts.length === 0 || parts[parts.length - 1] === '..') parts.push(part)
      else parts.pop()
    }
    const normalized = parts.join('/')

    return normalized === '..' || normalized.startsWith('../') ? null : normalized
  }

  const inScope: TestCommandHelper['inScope'] = (file, folder) => file === folder || file.startsWith(`${folder}/`)

  const namePattern: TestCommandHelper['namePattern'] = (names, criteria) => {
    const parts = [...names, ...(criteria.length > 0 ? [criteriaTagHelper.namePattern([...criteria])] : [])]

    return parts.length > 0 ? parts.map(part => `(?:${part})`).join('|') : null
  }

  const argv: TestCommandHelper['argv'] = input => [
    'test', '--reporter=junit', '--reporter-outfile', input.junit,
    '--preload', input.preload,
    ...(input.pattern != null ? ['-t', input.pattern] : []),
    ...(input.marker != null ? [input.marker] : []),
    ...(input.files.length > 0 ? input.files : [input.scope]).map(file => `./${file}`),
  ]

  return { scope, relativeIn, inScope, namePattern, argv }
}

export const testCommandHelper = createTestCommandHelper()

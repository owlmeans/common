import { describe, expect, test } from 'bun:test'
import { ProjectArea } from '../src/areas/consts.js'
import { CreationMode } from '../src/creation/consts.js'
import { creationModeHelper } from '../src/creation/mode.js'
import { CREATION_MODE_DEFAULT, CREATION_MONOLITH_APPS_MIN, CREATION_MONOLITH_REQUIREMENTS_MIN } from '../src/creation/mode/consts.js'
import * as barrel from '../src/index.js'
import { projectStructureHelper } from '../src/topology/structure.js'

describe('viable-common - creation mode (C15)', () => {
  test('the barrel exports the helper and its constants', () => {
    expect(barrel.creationModeHelper).toBe(creationModeHelper)
    expect(barrel.CREATION_MODE_DEFAULT).toBe(CreationMode.Stories)
    expect(CREATION_MONOLITH_APPS_MIN).toBe(2)
    expect(CREATION_MONOLITH_REQUIREMENTS_MIN).toBe(25)
  })

  test('one app and few requirements: stories, no reason', () => {
    const structure = projectStructureHelper.defaultFor([ProjectArea.Guest, ProjectArea.User], { split: false })
    expect(creationModeHelper.appsOf(structure)).toBe(1)
    expect(creationModeHelper.propose({ structure, requirements: 24 })).toEqual({
      suggested: CreationMode.Stories, reasons: [], apps: 1, requirements: 24,
    })
  })

  test('two apps suggest the monolith; requirements unknown are not counted', () => {
    const structure = projectStructureHelper.defaultFor([ProjectArea.Guest, ProjectArea.User, ProjectArea.Admin], { split: true })
    expect(creationModeHelper.appsOf(structure)).toBeGreaterThanOrEqual(2)
    const proposal = creationModeHelper.propose({ structure })
    expect(proposal.suggested).toBe(CreationMode.Monolith)
    expect(proposal.reasons).toEqual(['apps'])
    expect(proposal.requirements).toBeUndefined()
  })

  test('25 requirements suggest the monolith on one app', () => {
    expect(creationModeHelper.propose({ requirements: 25 })).toEqual({
      suggested: CreationMode.Monolith, reasons: ['requirements'], apps: 0, requirements: 25,
    })
    expect(creationModeHelper.propose({ requirements: Number.NaN }).suggested).toBe(CreationMode.Stories)
  })

  test('the mode in force is the person\'s known choice, else the default', () => {
    expect(creationModeHelper.inForce('monolith')).toBe(CreationMode.Monolith)
    expect(creationModeHelper.inForce('bogus')).toBe(CREATION_MODE_DEFAULT)
    expect(creationModeHelper.inForce(null)).toBe(CREATION_MODE_DEFAULT)
  })
})

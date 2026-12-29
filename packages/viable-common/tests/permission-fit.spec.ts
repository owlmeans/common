import { describe, expect, test } from 'bun:test'
import { PermissionClass, permissionFitHelper, ProjectArea } from '../src/index.js'

const { Owner, Member, User, None } = PermissionClass
const every = [Owner, Member, User, None]

describe('who may hold a permission before anybody grants it', () => {
  test('without organizations nobody is a member or an owner of one', () => {
    expect(every.map(defaultClass => permissionFitHelper.fit({ defaultClass, tenanted: true }))).toEqual([
      { bound: null, defaultClass: None }, { bound: null, defaultClass: None }, { bound: null, defaultClass: User }, { bound: null, defaultClass: None },
    ])
  })

  test('a member is one of an organization, whether the declaration says so or not', () => {
    const tenancy = { users: true, operators: false }
    expect(every.map(defaultClass => permissionFitHelper.fit({ defaultClass }, tenancy))).toEqual([
      { bound: ProjectArea.User, defaultClass: Owner }, { bound: ProjectArea.User, defaultClass: Member },
      { bound: null, defaultClass: User }, { bound: null, defaultClass: None },
    ])
  })

  test('inside an organization everybody means its members', () => {
    expect(permissionFitHelper.fit({ defaultClass: User, tenanted: true }, { users: false, operators: true }))
      .toEqual({ bound: ProjectArea.Operator, defaultClass: Member })
  })
})

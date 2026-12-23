import { describe, expect, test } from 'bun:test'
import { RecordExists } from '@owlmeans/resource'
import type { ResourceRecord } from '@owlmeans/resource'
import { LIST_KEY } from '../src/consts.js'
import { makeTestResource } from './context.js'

interface Note extends ResourceRecord {
  text: string
}

describe('create over a stale index entry', () => {
  /** A delete stopped between its two writes — the record gone, its id still in the index. */
  const interruptedDelete = async (alias: string) => {
    const resource = await makeTestResource<Note>(alias)
    await resource.create({ id: 'resume-flow', text: 'first' })
    await resource.db!.del('resume-flow')
    expect(await resource.db!.get<string[]>(LIST_KEY)).toEqual(['resume-flow'])

    return resource
  }

  test('create succeeds and reuses the entry rather than doubling it', async () => {
    const resource = await interruptedDelete('stale-create')

    expect(await resource.create({ id: 'resume-flow', text: 'second' })).toEqual({ id: 'resume-flow', text: 'second' })
    expect(await resource.db!.get<string[]>(LIST_KEY)).toEqual(['resume-flow'])
    expect(await resource.load('resume-flow')).toEqual({ id: 'resume-flow', text: 'second' })
    expect((await resource.list()).items).toEqual([{ id: 'resume-flow', text: 'second' }])
  })

  test('save succeeds — and every save after it, as every park after a lost one must', async () => {
    const resource = await interruptedDelete('stale-save')

    await resource.save({ id: 'resume-flow', text: 'second' })
    await resource.save({ id: 'resume-flow', text: 'third' })
    expect(await resource.load('resume-flow')).toEqual({ id: 'resume-flow', text: 'third' })
    expect(await resource.db!.get<string[]>(LIST_KEY)).toEqual(['resume-flow'])
  })

  test('a record that really exists still refuses a second create', async () => {
    const resource = await makeTestResource<Note>('real-duplicate')
    await resource.create({ id: 'note-1', text: 'first' })

    await expect(resource.create({ id: 'note-1', text: 'again' })).rejects.toBeInstanceOf(RecordExists)
    expect(await resource.load('note-1')).toEqual({ id: 'note-1', text: 'first' })
    expect(await resource.db!.get<string[]>(LIST_KEY)).toEqual(['note-1'])
  })

  test('an ordinary delete still drops the record and its entry', async () => {
    const resource = await makeTestResource<Note>('ordinary-delete')
    await resource.create({ id: 'note-1', text: 'first' })

    expect(await resource.delete('note-1')).toEqual({ id: 'note-1', text: 'first' })
    expect(await resource.db!.get<string[]>(LIST_KEY)).toEqual([])
    expect(await resource.load('note-1')).toBeNull()
  })
})

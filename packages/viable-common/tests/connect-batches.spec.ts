import { describe, expect, test } from 'bun:test'
import Ajv from 'ajv'
import { aliasOf, protocols } from '@owlmeans/entrypoint'
import { DEFAULT_GUARD } from '@owlmeans/auth-common'
import { RouteMethod, streamBodyOf } from '@owlmeans/route'
import { uploadSessionParamOf } from '@owlmeans/upload'
import { AGENT_STEER_PROMPT_MAX } from '../src/batch/consts.js'
import { AgentSteerArgsSchema } from '../src/batch/schemas.js'
import { connect, ConnectPaidGate } from '../src/connect/consts.js'
import { connectProtocols } from '../src/connect/entrypoints.js'
import { connectRef } from '../src/connect/references.js'
import {
  ConnectBatchOpenBodySchema, ConnectCardParamsSchema, ConnectCardReferencesBodySchema, ConnectMaterialQuerySchema,
  ConnectModifyBodySchema, ConnectRequestWithMaterialsBodySchema, ConnectSteerWithMaterialsBodySchema,
} from '../src/connect/schemas.js'
import { MATERIALS_LIMITS, MaterialsBatchKind } from '../src/materials/consts.js'

const ajv = new Ajv({ strict: false })

interface Contracted { contract?: { requestSchemas?: { body?: unknown, params?: unknown, query?: unknown } } }
const schemasOf = (protocol: unknown) => (protocol as Contracted).contract?.requestSchemas ?? {}
const address = (protocol: { route: { route: { method?: string, path: string } } }): string =>
  `${protocol.route.route.method!.toUpperCase()} ${protocol.route.route.path}`

describe('@owlmeans/viable-common — the files of a card, a request and a steering message through the connector', () => {
  const tree = connectProtocols({
    guard: DEFAULT_GUARD,
    gate: { alias: 'test-gate', params: ['owner'] },
    paid: Object.fromEntries(Object.values(ConnectPaidGate).map(kind => [kind, { alias: `gate-${kind}`, params: [kind] }])),
  })
  const { batches } = tree.project

  test('a batch is opened under the project, its upload tree hangs under the owned base — no open or abort of its own', () => {
    expect([address(batches.open), aliasOf(batches.open.route.route.parent)]).toEqual(['POST /project/:id/batches', connect.base])
    expect([batches.base.route.route.path, aliasOf(batches.base.route.route.parent)]).toEqual(['/project/batches', connect.base])
    expect(['abort' in batches]).toEqual([false])
    expect(batches.open.alias).toBe(connect.project.batches.open)
    expect([batches.state, batches.file, batches.remove, batches.seal, batches.view].map(address)).toEqual([
      'GET /:id', 'PUT /:id/file', 'DELETE /:id/file/:file', 'POST /:id/seal', 'GET /:id/view',
    ])
    for (const protocol of protocols(batches).filter(one => one !== batches.base && one !== batches.open)) {
      expect([protocol.alias, aliasOf(protocol.route.route.parent)]).toEqual([protocol.alias, connect.project.batches.base])
    }
    // The ownership gate alone everywhere: saving or uploading spends nothing.
    expect(protocols(batches).map(protocol => protocol.gate)).toEqual(protocols(batches).map(() => undefined))
    expect(uploadSessionParamOf(batches.file)).toBe('id')
    expect(streamBodyOf(batches.file.route.route)?.maxBytes).toBe(MATERIALS_LIMITS.fileBytes)
    expect([batches.state.alias, batches.file.alias, batches.remove.alias, batches.seal.alias]).toEqual([
      connect.project.batches.state, connect.project.batches.file, connect.project.batches.remove, connect.project.batches.seal,
    ])
  })

  test('a card\'s batch and one file\'s text are reads; the references switch a write — all under the owned base', () => {
    const { materials, references } = tree.cards

    expect([materials.get, materials.read, references].map(address)).toEqual([
      'GET /project/:id/cards/:cardId/materials', 'GET /project/:id/cards/:cardId/materials/content',
      'POST /project/:id/cards/:cardId/references',
    ])
    expect([materials.get, materials.read, references].map(protocol => aliasOf(protocol.route.route.parent)))
      .toEqual([connect.base, connect.base, connect.base])
    expect([materials.get, materials.read, references].map(protocol => protocol.gate)).toEqual([undefined, undefined, undefined])
    expect(schemasOf(materials.get).params).toEqual(ConnectCardParamsSchema)
    expect(schemasOf(materials.read).query).toEqual(ConnectMaterialQuerySchema)
    expect(schemasOf(references).body).toEqual(ConnectCardReferencesBodySchema)
  })

  test('a request and a steering message with files are routes of their own; the released ones are untouched', () => {
    const { request, requestWithMaterials, steer, steerWithMaterials, modify } = tree.project

    expect([address(requestWithMaterials), address(steerWithMaterials)])
      .toEqual(['POST /project/:id/request-with-materials', 'POST /project/:id/steer-with-materials'])
    expect([requestWithMaterials.gate, steerWithMaterials.gate]).toEqual([undefined, undefined])
    // The released routes keep their paths and their closed bodies.
    expect([address(request), address(steer), address(modify)])
      .toEqual(['POST /project/:id/request', 'POST /project/:id/steer', 'POST /project/:id/modify'])
    expect(schemasOf(request).body).toEqual(ConnectModifyBodySchema)
    expect(schemasOf(modify).body).toEqual(ConnectModifyBodySchema)
    expect(schemasOf(steer).body).toEqual(AgentSteerArgsSchema)
    expect(Object.keys(ConnectModifyBodySchema.properties)).toEqual(['prompt'])
    expect(Object.keys(AgentSteerArgsSchema.properties)).toEqual(['prompt'])
    expect(ajv.compile(ConnectModifyBodySchema)({ prompt: 'x', batch: 'b1' })).toBe(false)
    expect(ajv.compile(AgentSteerArgsSchema)({ prompt: 'x', batch: 'b1' })).toBe(false)
  })

  test('the open body: a kind, the card of a card batch, the references switch — closed', () => {
    const open = ajv.compile(ConnectBatchOpenBodySchema)

    expect(open({ kind: MaterialsBatchKind.Card, card: 'c1', readReferences: true })).toBe(true)
    expect(open({ kind: MaterialsBatchKind.Request })).toBe(true)
    expect(open({ kind: MaterialsBatchKind.Steer, card: null, readReferences: null })).toBe(true)
    expect(open({})).toBe(false)
    expect(open({ kind: 'project' })).toBe(false)
    expect(open({ kind: MaterialsBatchKind.Card, card: '' })).toBe(false)
    expect(open({ kind: MaterialsBatchKind.Card, card: 'c1', files: 3 })).toBe(false)
  })

  test('the references body names the switch, nothing else', () => {
    const references = ajv.compile(ConnectCardReferencesBodySchema)

    expect(references({ readReferences: true })).toBe(true)
    expect(references({ readReferences: false })).toBe(true)
    expect(references({})).toBe(false)
    expect(references({ readReferences: 'yes' })).toBe(false)
    expect(references({ readReferences: true, card: 'c1' })).toBe(false)
  })

  test('a request with files: `request`\'s prompt exactly, the batch optional', () => {
    const body = ajv.compile(ConnectRequestWithMaterialsBodySchema)

    expect((ConnectRequestWithMaterialsBodySchema as any).properties.prompt).toEqual(ConnectModifyBodySchema.properties.prompt)
    expect(body({ prompt: 'Make the header blue' })).toBe(true)
    expect(body({ prompt: 'Make the header blue', batch: 'b1' })).toBe(true)
    expect(body({ prompt: 'Make the header blue', batch: null })).toBe(true)
    expect(body({ prompt: '' })).toBe(false)
    expect(body({ prompt: 'x'.repeat(16385) })).toBe(false)
    expect(body({ prompt: 'x', batch: '' })).toBe(false)
    expect(body({ prompt: 'x', extra: true })).toBe(false)
  })

  test('a steering message with files: `steer`\'s prompt ceiling, the batch required', () => {
    const body = ajv.compile(ConnectSteerWithMaterialsBodySchema)

    expect(body({ prompt: 'Use this screenshot', batch: 'b1' })).toBe(true)
    expect(body({ prompt: 'x'.repeat(AGENT_STEER_PROMPT_MAX), batch: 'b1' })).toBe(true)
    expect(body({ prompt: 'x'.repeat(AGENT_STEER_PROMPT_MAX + 1), batch: 'b1' })).toBe(false)
    expect(body({ prompt: 'Use this screenshot' })).toBe(false)
    expect(body({ prompt: 'Use this screenshot', batch: null })).toBe(false)
    expect(body({ prompt: '', batch: 'b1' })).toBe(false)
    expect(body({ prompt: 'x', batch: 'b1', extra: true })).toBe(false)
  })

  test('the typed references name every new route', () => {
    expect([
      connectRef.project.batches.open.alias, connectRef.project.batches.state.alias, connectRef.project.batches.file.alias,
      connectRef.project.batches.remove.alias, connectRef.project.batches.seal.alias, connectRef.project.batches.view.alias,
      connectRef.project.requestWithMaterials.alias, connectRef.project.steerWithMaterials.alias,
      connectRef.cards.materials.get.alias, connectRef.cards.materials.read.alias, connectRef.cards.references.alias,
    ]).toEqual([
      connect.project.batches.open, connect.project.batches.state, connect.project.batches.file,
      connect.project.batches.remove, connect.project.batches.seal, connect.project.batches.view,
      connect.project.requestWithMaterials, connect.project.steerWithMaterials,
      connect.cards.materials.get, connect.cards.materials.read, connect.cards.references,
    ])
  })
})

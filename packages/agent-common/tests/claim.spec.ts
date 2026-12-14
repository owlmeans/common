import { describe, expect, test } from 'bun:test'
import { ResilientError } from '@owlmeans/error'
import { AgentCommonError, PipelineClaimLost, PipelineRunStatus } from '../src/index.js'
import type { PipelineRun } from '../src/index.js'

/**
 * Who holds a run: the row's holder fields and the error a displaced invocation receives. The error
 * crosses process boundaries — a remote store refuses a save — so it must come back as itself.
 */

describe('agent-common — the run claim', () => {
  test('a lost claim is an agent error of its own, and survives being marshalled', () => {
    const lost = new PipelineClaimLost('run-1:displaced')

    expect(lost).toBeInstanceOf(AgentCommonError)
    expect(lost.message).toBe('agent:pipeline-claim-lost:run-1:displaced')
    expect(lost.type).toBe(PipelineClaimLost.typeName)

    const back = ResilientError.ensure(ResilientError.marshal(lost))
    expect(back).toBeInstanceOf(PipelineClaimLost)
    expect(back.message).toBe(lost.message)
  })

  test('a row may name its holder, and a row no claim wrote names none', () => {
    const base: PipelineRun = {
      runId: 'r', pipeline: 'p', version: 1, scope: 's', status: PipelineRunStatus.Running,
      completed: [], pending: [], state: '{}', stateChars: 2, warnings: [], attempts: 0,
      startedAt: 'T', heartbeatAt: 'T', updatedAt: 'T',
    }
    const held: PipelineRun = { ...base, owner: 'worker-1:abc', claimedAt: '2026-12-10T00:00:00.000Z' }

    expect(base.owner).toBeUndefined()
    expect(held.owner).toBe('worker-1:abc')
    expect(JSON.parse(JSON.stringify(base))).not.toHaveProperty('owner')
  })
})

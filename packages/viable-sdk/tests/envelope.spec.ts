import { describe, expect, test } from 'bun:test'
import { ConnectHarness, ModelTaskMode, ModelTaskResultKind, ModelTaskRole, RecordInteractionPlanSchema } from '@owlmeans/viable-common'
import type { ModelTask } from '@owlmeans/viable-common'
import { makeTaskEnvelopeModel } from '../src/task/envelope.js'

const task = (patch: Partial<ModelTask> = {}): ModelTask => ({
  id: 'T1',
  projectId: 'p1',
  role: 'senior-developer',
  tier: 'strong' as ModelTask['tier'],
  attempt: 0,
  mode: ModelTaskMode.Text,
  system: 'you write TypeScript',
  messages: [{ role: ModelTaskRole.User, content: 'write a function' }],
  expiresAt: new Date().toISOString(),
  ...patch,
})

describe('viable-sdk — what the parent agent is told', () => {
  test('every harness preserves contextual CRUDL instructions, host bindings and the structured answer', () => {
    const plan = { entity: 'Document', ownerEntity: 'Task', capabilities: ['create'], placement: 'contextual',
      presentation: 'inline', hostScreen: 'Tasks/List', selectionComponents: ['sources/web/src/components/task/list.tsx'], parentKey: 'taskId', recordKey: 'id' }
    const model = makeTaskEnvelopeModel(task({ mode: ModelTaskMode.Json,
      system: 'Keep task documents inside the open task detail. Never add an upload sidebar item.',
      messages: [{ role: ModelTaskRole.User, content: JSON.stringify({ host: 'Tasks/List', selectedTask: 'task-A' }) }],
      outputSchema: RecordInteractionPlanSchema,
    }))
    for (const harness of Object.values(ConnectHarness)) {
      const envelope = model.renderTaskEnvelope({ harness })
      expect(envelope).toContain('Never add an upload sidebar item')
      expect(envelope).toContain('task-A')
      expect(envelope).toContain('ownerEntity')
      expect(envelope).toContain('hostScreen')
      expect(envelope).toContain('selectionComponents')
    }
    const parsed = model.parseTaskResult(JSON.stringify(plan))
    expect(parsed.problem).toBeUndefined()
    expect(parsed.result).toMatchObject({ kind: ModelTaskResultKind.Json, json: plan })
  })
  test('names the task, the follow-up call and the isolation, before the material', () => {
    const text = makeTaskEnvelopeModel(task()).renderTaskEnvelope({ harness: ConnectHarness.ClaudeCode })

    expect(text).toContain('T1')
    expect(text).toContain('submit_task_result')
    // The instruction has to precede the conversation: a model that stops reading early must
    // still have read what it is being asked to do.
    expect(text.indexOf('HOW TO RUN THIS')).toBeLessThan(text.indexOf('--- CONVERSATION'))
    expect(text).toContain('do not answer it yourself')
  })

  test('asks each harness for isolation in its own vocabulary', () => {
    expect(makeTaskEnvelopeModel(task()).renderTaskEnvelope({ harness: ConnectHarness.ClaudeCode })).toContain('viable-worker')
    const codex = makeTaskEnvelopeModel(task()).renderTaskEnvelope({ harness: ConnectHarness.Codex })
    expect(codex).toContain('INLINE')
    expect(codex).toContain('SYSTEM\nPROMPT first')
    expect(codex).toContain('Do not pass this\nouter HOW TO RUN')
    expect(codex).toContain('never a JSON tool-call array')
    expect(makeTaskEnvelopeModel(task()).renderTaskEnvelope({ harness: ConnectHarness.OpenCode })).toContain('@viable-worker')
    // A harness nobody wrote a block for still gets the request, stated rather than mechanised.
    expect(makeTaskEnvelopeModel(task()).renderTaskEnvelope({ harness: ConnectHarness.Other })).toContain('fresh, isolated context')
  })

  test('a retry says so, and why the previous answer was refused', () => {
    const text = makeTaskEnvelopeModel(task({ attempt: 1, feedback: 'not valid JSON' })).renderTaskEnvelope({ harness: ConnectHarness.Codex })

    expect(text).toContain('attempt 2')
    expect(text).toContain('not valid JSON')
  })

  test('carries the schema for a structured answer and the tools for an open one', () => {
    const json = makeTaskEnvelopeModel(task({ mode: ModelTaskMode.Json, outputSchema: { type: 'object', properties: { a: { type: 'string' } } } })).renderTaskEnvelope({ harness: ConnectHarness.Other })
    expect(json).toContain('OUTPUT SCHEMA')
    // Compact: the schema is one line, never indented (F5b-18).
    expect(json).toContain('--- OUTPUT SCHEMA ---\n{"type":"object","properties":{"a":{"type":"string"}}}\n')
    expect(json).toContain('ONE JSON object')

    const tools = makeTaskEnvelopeModel(task({ mode: ModelTaskMode.Tools, tools: [{ name: 'read', parameters: {} }] })).renderTaskEnvelope({ harness: ConnectHarness.Other })
    expect(tools).toContain('TOOLS THE SUBAGENT MAY CALL')
    expect(tools).toContain('read')
  })

  test('names the model the parent said it would use, when it said', () => {
    const text = makeTaskEnvelopeModel(task()).renderTaskEnvelope({
      harness: ConnectHarness.ClaudeCode, tiers: { strong: 'opus' },
    })

    expect(text).toContain('run on: opus')
  })
})

describe('viable-sdk — checking the answer before the platform sees it', () => {
  test('text passes through verbatim', () => {
    const { result } = makeTaskEnvelopeModel(task()).parseTaskResult('  hello  ')

    expect(result?.kind).toBe(ModelTaskResultKind.Text)
    expect(result?.text).toBe('  hello  ')
  })

  test('a fenced JSON answer is unwrapped rather than refused', () => {
    // Models fence JSON however firmly they are told not to; refusing that would cost a whole
    // retry for a formatting habit.
    const { result } = makeTaskEnvelopeModel(task({ mode: ModelTaskMode.Json })).parseTaskResult('```json\n{"a":1}\n```')

    expect(result?.json).toEqual({ a: 1 })
  })

  test('prose where JSON was asked for is refused with an instruction, not an error', () => {
    const { result, problem } = makeTaskEnvelopeModel(task({ mode: ModelTaskMode.Json })).parseTaskResult('Sure! Here you go.')

    expect(result).toBeUndefined()
    expect(problem).toContain('valid JSON')
  })

  test('an array where one object was asked for is refused', () => {
    const { problem } = makeTaskEnvelopeModel(task({ mode: ModelTaskMode.Json })).parseTaskResult('[{"a":1}]')

    expect(problem).toContain('single JSON object')
  })

  test('a tool the task never offered is refused, and the refusal names what is available', () => {
    const { problem } = makeTaskEnvelopeModel(task({ mode: ModelTaskMode.Tools, tools: [{ name: 'read', parameters: {} }] })).parseTaskResult('[{"name":"rm","args":{}}]')

    expect(problem).toContain('rm')
    expect(problem).toContain('read')
  })

  test('a valid tool call list is accepted, and missing args default to empty', () => {
    const { result } = makeTaskEnvelopeModel(task({ mode: ModelTaskMode.Tools, tools: [{ name: 'read', parameters: {} }] })).parseTaskResult('[{"name":"read"}]')

    expect(result?.toolCalls).toEqual([{ name: 'read', args: {} }])
  })

  test('an empty answer is refused with the one instruction that fixes it', () => {
    expect(makeTaskEnvelopeModel(task()).parseTaskResult('   ').problem).toContain('empty')
    expect(makeTaskEnvelopeModel(task()).parseTaskResult(null).problem).toContain('empty')
  })
})

describe('a tools task ends with a call or with the last word', () => {
  const toolTask = {
    id: 't1', projectId: 'p1', role: 'coder', tier: 'strong', effort: 'low', attempt: 0,
    mode: 'tools', messages: [{ role: 'user', content: 'go' }],
    tools: [{ name: 'write_file', parameters: {} }],
  } as never

  test('a JSON array of calls is the documented shape', () => {
    const { result, problem } = makeTaskEnvelopeModel(toolTask).parseTaskResult('[{"name":"write_file","args":{}}]')

    expect(problem).toBeUndefined()
    expect(result?.toolCalls).toEqual([{ name: 'write_file', args: {} }])
  })

  test('a single call sent bare is accepted', () => {
    const { result } = makeTaskEnvelopeModel(toolTask).parseTaskResult('{"name":"write_file"}')

    expect(result?.toolCalls).toEqual([{ name: 'write_file', args: {} }])
  })

  test('prose is the model finishing, and is accepted as text', () => {
    // Refusing it stalls the agent loop it was ending — the run then dies of exhausted retries
    // with nothing wrong anywhere.
    const { result, problem } = makeTaskEnvelopeModel(toolTask).parseTaskResult('Nothing left to change.')

    expect(problem).toBeUndefined()
    expect(result?.kind).toBe(ModelTaskResultKind.Text)
    expect(result?.text).toContain('Nothing left')
  })

  test('a tool the task never offered is still refused', () => {
    const { problem } = makeTaskEnvelopeModel(toolTask).parseTaskResult('[{"name":"rm_rf","args":{}}]')

    expect(problem).toContain('write_file')
  })
})

describe('a JSON answer is checked against the schema before the platform sees it', () => {
  const jsonTask = {
    id: 't2', projectId: 'p1', role: 'middle-ba', tier: 'standard', effort: 'low', attempt: 0,
    mode: 'json', messages: [{ role: 'user', content: 'go' }],
    outputSchema: {
      type: 'object',
      properties: { entities: { type: 'array', items: { type: 'string' } } },
      required: ['entities'],
    },
  } as never

  test('an answer that satisfies the schema is accepted', () => {
    const { result, problem } = makeTaskEnvelopeModel(jsonTask).parseTaskResult('{"entities":["Task"]}')

    expect(problem).toBeUndefined()
    expect(result?.json).toEqual({ entities: ['Task'] })
  })

  test('a missing required field is refused HERE, naming the field', () => {
    // The subagent's context is still open at this point, so the parent can ask again cheaply. A
    // mismatch the platform catches instead costs a whole round trip, a new task and another wait.
    const { problem } = makeTaskEnvelopeModel(jsonTask).parseTaskResult('{"other":1}')

    expect(problem).toContain('OUTPUT SCHEMA')
    expect(problem).toContain('entities')
  })

  test('a wrong type is refused with the path that is wrong', () => {
    const { problem } = makeTaskEnvelopeModel(jsonTask).parseTaskResult('{"entities":"Task"}')

    expect(problem).toContain('/entities')
  })

  test('a schema we cannot compile never refuses an answer', () => {
    // An answer must not be rejected because of an inability of ours to check it — the platform
    // validates again either way.
    const broken = { ...(jsonTask as never as Record<string, unknown>), outputSchema: { type: 'nonsense' } }
    const { result, problem } = makeTaskEnvelopeModel(broken as never).parseTaskResult('{"anything":true}')

    expect(problem).toBeUndefined()
    expect(result?.json).toEqual({ anything: true })
  })
})

describe('the block telling a parent HOW to run a task', () => {
  const task = {
    id: 't1', projectId: 'p1', role: 'coder', tier: 'strong', effort: 'low', attempt: 0,
    mode: 'text', messages: [{ role: 'user', content: 'go' }],
  } as never

  test('no harness asserts the worker already exists', () => {
    // `install_harness` is what writes it, nothing in the flow requires that to have been run, and
    // a block naming the file as a fact sent a literal agent to a subagent type it did not have —
    // on the first task, before it had done anything.
    for (const harness of Object.values(ConnectHarness)) {
      const text = makeTaskEnvelopeModel(task).renderTaskEnvelope({ harness })
      if (!text.includes('viable-worker')) continue
      expect(text).toContain('install_harness')
    }
  })

  test('every harness offers a way through when the worker is absent', () => {
    for (const harness of Object.values(ConnectHarness)) {
      const text = makeTaskEnvelopeModel(task).renderTaskEnvelope({ harness }).toLowerCase()

      expect(text.includes('inline') || text.includes('isolated context')).toBe(true)
    }
  })
})

import {
  cardHelper, changesHelper, DEFAULT_COMMIT_TIMEOUT, PlanningForbidden, TransitionAction, WorkcardKind,
} from '@owlmeans/planning'
import type {
  ExecuteOptions, ExecuteRequest, PlanningFacade, PlanningScope, TransitionExecution, Workcard,
} from '@owlmeans/planning'
import { creatorHelper } from '../executor/creator.js'
import type { PlanningAccess } from '../types.js'
import { makePlanningAccessModel } from '../utils/access.js'
import type { ExecutionHelper } from './execution/types.js'

export const createExecutionHelper = (): ExecutionHelper => {
  const wireExecution = (body: ExecuteRequest, scope: PlanningScope): TransitionExecution => {
    const { wait: _wait, timeout: _timeout, actor: _actor, ...exec } = body
    if (exec.action === TransitionAction.Create && exec.card != null && typeof exec.card === 'object') {
      const { createdBy: _createdBy, ...draft } = exec.card
      exec.card = draft
    }
    return creatorHelper.withCreator(exec, scope)
  }

  const executeOptionsOf = (body: Pick<ExecuteRequest, 'wait' | 'timeout'>, maxPoll: number): ExecuteOptions => {
    const ceiling = maxPoll * 1000
    if (body.wait !== true) {
      return {}
    }
    const asked = Number(body.timeout ?? DEFAULT_COMMIT_TIMEOUT)
    return { wait: true, timeout: Math.min(Number.isFinite(asked) && asked > 0 ? asked : DEFAULT_COMMIT_TIMEOUT, ceiling) }
  }

  const assertExecutionWrites = async (
    facade: PlanningFacade, input: TransitionExecution, access?: PlanningAccess
  ): Promise<void> => {
    // A create may name its parents in `changes` as well: they are judged like the draft's own.
    const exec = changesHelper.settleCreate(input)
    if (access?.writes == null) {
      return
    }
    const model = makePlanningAccessModel(access)
    const admitted = async (card: Workcard, seen = new Set<string>()): Promise<boolean> => {
      if (model.writableIn(card)) return true
      if (card.id != null && seen.has(card.id)) return false
      if (card.id != null) seen.add(card.id)
      for (const id of card.parents) {
        const parent = await facade.cards.load(id)
        if (parent != null && await admitted(parent, seen)) return true
      }
      return false
    }

    if (exec.action === TransitionAction.Create && exec.card != null && typeof exec.card === 'object') {
      const parents = cardHelper.normalizeParents(exec.card.parent, exec.card.parents)
      const nests = exec.card.kind === WorkcardKind.Project
      if (parents.length === 0) {
        // A project of its own stands in no container: the grant alone decides it.
        if (nests) return
        throw new PlanningForbidden('writes:root')
      }
      const granted = nests && Array.isArray(access.grants?.createProjects) ? access.grants.createProjects : []
      for (const id of parents.filter(parent => !granted.includes(parent))) {
        const parent = await facade.cards.load(id)
        if (parent != null && !await admitted(parent)) {
          throw new PlanningForbidden(`writes:${id}`)
        }
      }
      return
    }
    for (const id of cardHelper.normalizeParents(exec.changes?.parent, exec.changes?.parents)) {
      const target = await facade.cards.load(id)
      if (target != null && !await admitted(target)) throw new PlanningForbidden(`writes:destination:${id}`)
    }
    if (typeof exec.card === 'string' && exec.card !== '') {
      const card = await facade.cards.load(exec.card)
      if (card != null && !await admitted(card)) {
        throw new PlanningForbidden(`writes:${exec.card}`)
      }
    }
  }

  const assertExecutionGranted = async (
    facade: PlanningFacade, input: TransitionExecution, access?: PlanningAccess
  ): Promise<void> => {
    const exec = changesHelper.settleCreate(input)
    await assertExecutionWrites(facade, exec, access)
    if (access?.grants == null) {
      return
    }
    const model = makePlanningAccessModel(access)
    if (exec.action === TransitionAction.Create && typeof exec.card === 'object' && exec.card?.kind === WorkcardKind.Project) {
      model.assertGranted('createProjects', cardHelper.normalizeParents(exec.card.parent, exec.card.parents)[0])
      return
    }
    if (exec.action === TransitionAction.Delete && typeof exec.card === 'string') {
      const card = await facade.cards.load(exec.card)
      if (card != null && cardHelper.isProject(card)) {
        model.assertGranted('deleteProjects', card.id)
      }
    }
  }

  return { wireExecution, executeOptionsOf, assertExecutionWrites, assertExecutionGranted }
}

export const executionHelper = createExecutionHelper()

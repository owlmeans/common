import { createService } from '@owlmeans/context'
import type { BasicContext } from '@owlmeans/context'
import { IAM_LOCAL_ANSWER_SERVICE } from './consts.js'
import type { IamLocalAnswerService, IamLocalAnswers } from './types.js'

/** The local-answer seam over the deployment's own answers — see {@link IamLocalAnswerService}. */
export const createIamLocalAnswerService = (
  answers: IamLocalAnswers, alias: string = IAM_LOCAL_ANSWER_SERVICE
): IamLocalAnswerService => createService<IamLocalAnswerService>(alias, {
  organizationEntity: async (request, entitySlug) => await answers.organizationEntity(request, entitySlug),
})

/** The context's local-answer seam, or null where none is registered. Package-internal. */
export const localAnswerOf = (context: BasicContext<any>): IamLocalAnswerService | null =>
  context.hasService(IAM_LOCAL_ANSWER_SERVICE) ? context.service<IamLocalAnswerService>(IAM_LOCAL_ANSWER_SERVICE) : null

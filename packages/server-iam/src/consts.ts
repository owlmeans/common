export const SERVER_IAM_SERVICE = 'server-iam-service'

/**
 * The runtime IAM API's owner-only leaf paths and the refusal of its admin routes are the IAM
 * contract's (`@owlmeans/iam`): the provider that serves them and this relying-party client read one
 * value. Re-exported so a relying party keeps importing them from here.
 */
export { ADMIN_REFUSAL, IAM_RUNTIME_ADMIN_ROUTES } from '@owlmeans/iam'

/**
 * The alias of the optional local-answer seam (`IamLocalAnswerService`): what a context registers
 * (`appendIamLocalAnswer`) to answer a runtime question itself before the runtime client asks the
 * provider — a deployment's own stand-in identity, which carries no provider session. A context
 * without it calls the provider for every question, exactly as before.
 */
export const IAM_LOCAL_ANSWER_SERVICE = 'iam-local-answer'

export const SERVER_IAM_SERVICE = 'server-iam-service'

/**
 * The runtime IAM API's owner-only leaf paths and the refusal of its admin routes are the IAM
 * contract's (`@owlmeans/iam`): the provider that serves them and this relying-party client read one
 * value. Re-exported so a relying party keeps importing them from here.
 */
export { ADMIN_REFUSAL, IAM_RUNTIME_ADMIN_ROUTES } from '@owlmeans/iam'

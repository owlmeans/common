/**
 * Keys the target cannot authenticate without.
 *
 * Reported exactly like the publisher's `ConfigureAck.missing`: a key with an EMPTY value counts
 * as MISSING, because a push that ran before a secret existed leaves one behind, and a target
 * holding `OIDC_CLIENT=''` is a target whose users can never sign in — with nothing anywhere
 * saying so.
 */
export const REQUIRED_ENV_KEYS = ['OIDC_ISSUER_URL', 'OIDC_CLIENT', 'OIDC_SECRET']

/** What an agent does about {@link REQUIRED_ENV_KEYS} that have not arrived: nothing a person could answer. */
export const LOCAL_SETTINGS_ABSENT = [
  'The sign-in settings are the PLATFORM\'s: it creates them and writes them into .env itself. Never ask the',
  'user for one and never write one yourself — no person has these values.',
  '  - Until the project is initialized they are not there yet: wait for it (project_status).',
  '  - Afterwards the platform sends them again when this connector opens its next session, and with every',
  '    change of the project configuration. If they stay away, tell the user that the platform could not',
  '    set up the sign-in — not that a value is needed from them.',
]

/**
 * The api's and the worker's environment — the process side of the target.
 *
 * Everything a server may hold lives here and nowhere else: the database URL, the queue URL, the
 * OIDC secret.
 */
export const ROOT_ENV_FILE = '.env'

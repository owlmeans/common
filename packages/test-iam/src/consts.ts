/** The only interface the mock listens on: it is never reachable from outside the machine. */
export const IAM_MOCK_HOST = '127.0.0.1'

/** The shape version of a saved {@link IamMockState}. */
export const IAM_MOCK_STATE_VERSION = 1

/**
 * The cookie that signs a browser in without the picker: its value names a persona (id or e-mail).
 * Set it on the issuer's host; cookies ignore ports, so one cookie serves every port of the host.
 */
export const IAM_MOCK_PERSONA_COOKIE = 'test-iam-persona'

/** The service alias the mock's provider is registered under — its issuer is built from it. */
export const IAM_MOCK_SERVICE = 'test-iam'

/** The alias of the mock's HTTP server (the `ApiServer` the provider mounts on). */
export const IAM_MOCK_HTTP = 'test-iam-http'

/** The alias of the account service the provider asks for claims. */
export const IAM_MOCK_ACCOUNT_SERVICE = 'test-iam-account'

/** The alias of the provider's storage. */
export const IAM_MOCK_ADAPTER_SERVICE = 'test-iam-adapter'

/** The default alias of {@link IamMock.iamService}. */
export const IAM_MOCK_IAM_SERVICE = 'test-iam-service'

/** Where the provider is mounted: the issuer is `<origin>/oidc`. */
export const IAM_MOCK_OIDC_PATH = 'oidc'

/** The query parameter the persona picker submits. */
export const IAM_MOCK_PERSONA_PARAM = 'persona'

/** The query parameter the picker's cancel button submits. */
export const IAM_MOCK_CANCEL_PARAM = 'cancel'

/** The prefix of the organization a persona without one belongs to. */
export const IAM_MOCK_PERSONAL_PREFIX = 'personal-'

/** The most events kept (oldest dropped first). */
export const IAM_MOCK_EVENT_LIMIT = 2000

/**
 * The unbound permission whose holder may list every organization of a client
 * (`GET <runtime>/organizations/all`) when neither the options nor a saved state name another — the
 * platform's fixed owner marker.
 */
export const IAM_MOCK_ADMIN_PERMISSION = 'project--admin'

/** Where a generated app's web takes the provider's answer — the platform's `TARGET_OIDC_CALLBACK_PATH`. */
export const IAM_MOCK_CALLBACK_PATH = '/dispatcher'

/**
 * The variable a generated app's backend reads its client's tenancy flags from (`users`, `operators`,
 * comma-separated) — the platform's `IAM_TENANCY`.
 */
export const IAM_MOCK_TENANCY_ENV = 'IAM_TENANCY'

/** The persona key that owns its organization when a persona source names no owners. */
export const IAM_MOCK_OWNER_PERSONA = 'owner'

/** The e-mail domain of a persona source that names no e-mail: `<key>@personas.test`. */
export const IAM_MOCK_PERSONA_EMAIL_DOMAIN = 'personas.test'

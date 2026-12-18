/**
 * What a process the test commands start (a test stack's servers, a check job) takes from the hosting
 * process's environment by name: `bun` on PATH, a home, a user, a locale, a terminal, TLS trust
 * locations. Everything else the process needs is handed over on purpose — the tree's own `.env`
 * (`backendEnv`), the stack's hermetic variables, the test variables.
 */
export const TEST_CHILD_ENV_KEYS: readonly string[] = Object.freeze([
  'PATH', 'HOME', 'USER', 'LOGNAME', 'SHELL', 'TERM', 'TMPDIR', 'TZ', 'LANG', 'CI',
  // Where TLS trust comes from, behind a private CA. Locations, not credentials.
  'SSL_CERT_FILE', 'SSL_CERT_DIR', 'NODE_EXTRA_CA_CERTS',
  'NODE_ENV', 'NODE_OPTIONS',
])

/**
 * What passes by prefix: the locale (`LC_*`), Bun's own settings (`BUN_*`), the XDG directories the
 * browser cache lives under (`XDG_*`) and where Playwright's browsers are (`PLAYWRIGHT_*`).
 */
export const TEST_CHILD_ENV_PREFIXES: readonly string[] = Object.freeze(['LC_', 'BUN_', 'XDG_', 'PLAYWRIGHT_'])

/**
 * A name that reads as a credential never passes from the host, whatever list admits it: the LLM
 * proxy's and the OpenAI proxy's settings (D4: the proxy secret never enters a target process), secrets,
 * passwords, keys, tokens and the registry configuration (`BUN_CONFIG_*`, `NPM_CONFIG_*`, whose URLs may
 * carry one).
 */
export const TEST_CHILD_ENV_DENIED = /^LLM_PROXY_|^OPENAI_PROXY_|^BUN_CONFIG_|^NPM_CONFIG_|SECRET|PASSWORD|PASSWD|_API_KEY$|_KEY$|TOKEN|CREDENTIAL|_AUTH$/i

/**
 * Where an install resolves packages — what a shell command run in the tree (`bun install`, `bun add`, a
 * `bunx`) takes from the host beside the allow-list, by these exact names, and only while the value is an
 * http(s) URL with no user or password in it (`childEnvHelper.composeCommand`). Every other registry
 * setting (a token, an auth line, a scope) stays denied.
 */
export const CHILD_ENV_REGISTRY_KEYS: readonly string[] = Object.freeze(['BUN_CONFIG_REGISTRY', 'NPM_CONFIG_REGISTRY', 'npm_config_registry'])

/**
 * The outbound proxy a host behind one sets — what every child takes beside the allow-list (an install reaches
 * its registry, the target's servers and tests reach the network), by these exact names, with any user and
 * password cut out of the value (`childEnvHelper`): the proxy's location passes, its credential never does. A
 * value that does not read as a location stays behind.
 */
export const CHILD_ENV_PROXY_KEYS: readonly string[] = Object.freeze(['HTTP_PROXY', 'HTTPS_PROXY', 'http_proxy', 'https_proxy'])

/** The hosts the proxy is bypassed for — a host list, never a credential: passed as set beside {@link CHILD_ENV_PROXY_KEYS}. */
export const CHILD_ENV_NO_PROXY_KEYS: readonly string[] = Object.freeze(['NO_PROXY', 'no_proxy'])

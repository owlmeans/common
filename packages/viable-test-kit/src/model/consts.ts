/** The control API's prefix on the fake model's server. */
export const FAKE_MODEL_CONTROL_PATH = '/__viable'

/** The chat-completions path, under any prefix (`/v1/chat/completions`, `/chat/completions`). */
export const FAKE_MODEL_COMPLETIONS_SUFFIX = '/chat/completions'

/** The models list some clients read first. */
export const FAKE_MODEL_MODELS_SUFFIX = '/models'

/** The base path a client is configured with. */
export const FAKE_MODEL_BASE_PATH = '/v1'

/** The model id the fake reports when a call names none. */
export const FAKE_MODEL_ID = 'viable-fake-model'

/** The interface the fake listens on by default. */
export const FAKE_MODEL_HOST = '127.0.0.1'

/** How many calls the fake remembers; the oldest go first. */
export const FAKE_MODEL_CALL_LIMIT = 1000

/** How much of the last user message a call's summary carries. */
export const FAKE_MODEL_SUMMARY_TEXT = 200

/** How long the largest request body may be. */
export const FAKE_MODEL_BODY_LIMIT = 32 * 1024 * 1024

/** The message an unscripted call's 500 starts with. */
export const FAKE_MODEL_UNSCRIPTED = 'unscripted model call'

/** The refusals `assertScripted` fails a test for. */
export const FAKE_MODEL_FAILING_REFUSALS: readonly string[] = Object.freeze(['unscripted', 'schema', 'malformed', 'unauthorized'])

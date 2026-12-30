/** What stands in a text where a secret value was. */
export const STACK_SECRET_MARK = '[redacted]'

/**
 * A variable whose name says its value is a secret: a key, a token, a password, a connection string. Wider than the
 * child environment's own list: a word lost from a log line costs little, a value that leaves the slot cannot be called back.
 */
export const STACK_SECRET_NAME =
  /SECRET|PASSW|PASSPHRASE|CREDENTIAL|PRIVATE_KEY|TOKEN(?!S)|APIKEY|(?:^|_)(?:KEY|PK|PASS|PWD|AUTH|DSN)$|(?:DATABASE|VALKEY|REDIS|MONGO\w*|AMQP)_UR[IL]$|CONNECTION_STRING/i

/** A connection string whatever its variable is called: an address that carries its user, or one of no web scheme. */
export const STACK_SECRET_URL = /^(?!(?:https?|wss?|file):\/\/)[a-z][a-z0-9+.-]*:\/\/\S+$|^[a-z][a-z0-9+.-]*:\/\/[^\s/@]*@/i

/** The password of an address, up to the last `@` before its path: one that was not encoded may hold an `@` itself. */
export const STACK_SECRET_PASSWORD = /^[a-z][a-z0-9+.-]*:\/\/[^\s/:@]*:([^\s/]+)@/i

/** A generated value whatever its variable is called — letters of both cases with digits, or a long hexadecimal one; never a path. */
export const STACK_SECRET_VALUE = /^(?!\/)(?=.*[A-Z])(?=.*[a-z])(?=.*\d)[\w+/=.~-]{20,}$|^[0-9a-fA-F]{32,}$/

/** What a secret-named variable may hold that is no secret: a switch. */
export const STACK_SECRET_SWITCH = /^(?:true|false)$/i

/** The shortest value that is looked for: a shorter one is part of ordinary words and numbers. */
export const STACK_SECRET_MIN = 4

/** From this length on a value is removed wherever it stands; a shorter one only as a word of its own. */
export const STACK_SECRET_ANYWHERE = 8

/**
 * A logger cuts long texts, so a value may stand in a line without its end. From `value` characters on, a value's first
 * `lead` characters are enough to know it by, and what follows them goes with them.
 */
export const STACK_SECRET_CUT = Object.freeze({ value: 20, lead: 12 })

/** What no variable names: a bearer credential, a provider's key, the value of a secret-named field, the user of an address. */
export const STACK_SECRET_TEXTS: ReadonlyArray<readonly [RegExp, string]> = Object.freeze([
  [/((?:authorization|cookie|passw(?:or)?d|api[_-]?key|access[_-]?token|refresh[_-]?token|client[_-]?secret)\\?["']?\s*[:=]\s*\\?["']?(?:(?:basic|bearer|digest|token|probe)\s+)?)([^\s"'\\,;}\]]{8,})/gi, `$1${STACK_SECRET_MARK}`],
  [/\bBearer\s+[A-Za-z0-9._~+/=-]{8,}/gi, `Bearer ${STACK_SECRET_MARK}`],
  [/(?<![\w-])sk-[A-Za-z0-9_*.-]{12,}/g, STACK_SECRET_MARK],
  [/(:\/\/)[^\s/"'\\]+@/g, `$1${STACK_SECRET_MARK}@`],
])

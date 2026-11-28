/** Key words of one need, at most. */
export const NEED_TERMS_MAX = 8

/** The need's leading key words a code block must show — the need's subject comes first in its words. */
export const NEED_CORE_TERMS = 4

/** Words a need is never judged by — function words and what every application says of itself. */
export const NEED_STOP_WORDS: ReadonlySet<string> = new Set([
  'a', 'an', 'the', 'and', 'or', 'nor', 'of', 'for', 'to', 'in', 'on', 'at', 'by', 'with', 'without', 'from', 'into', 'onto',
  'over', 'under', 'via', 'as', 'is', 'are', 'was', 'were', 'be', 'been', 'it', 'its', 'this', 'that', 'these', 'those', 'so',
  'can', 'could', 'should', 'would', 'will', 'must', 'may', 'might', 'shall', 'use', 'uses', 'using', 'used', 'make', 'makes',
  'let', 'lets', 'allow', 'allows', 'able', 'support', 'supports', 'provide', 'provides', 'need', 'needs', 'want', 'wants',
  'way', 'also', 'any', 'all', 'each', 'every', 'one', 'two', 'new', 'own', 'other', 'some', 'more', 'most', 'app', 'apps',
  'application', 'applications', 'user', 'users', 'people', 'person', 'project', 'product', 'our', 'your', 'their', 'them',
  'they', 'we', 'you', 'when', 'where', 'which', 'what', 'how', 'who', 'then', 'than', 'just', 'only', 'not', 'no', 'do',
  'does', 'done', 'get', 'gets', 'set', 'sets', 'feature', 'story', 'card', 'thing', 'things', 'like', 'such', 'there', 'here',
  'about', 'between', 'through', 'within', 'per', 'etc', 'package', 'library', 'sdk', 'module', 'code', 'typescript',
])

/** Two-letter words a need is still judged by. */
export const NEED_SHORT_WORDS: ReadonlySet<string> = new Set(['ws', 'io', 'ui', 'db'])

/** The forms a key word is also spelled with — by its singular form; each a word of its own, never a substring. */
export const NEED_FORMS: Readonly<Record<string, readonly string[]>> = Object.freeze({
  http: ['https', 'request', 'response', 'fetch', 'streamable'],
  serve: ['server', 'serving', 'handler', 'listen'],
  server: ['serve', 'serving', 'handler', 'listen'],
  serving: ['serve', 'server', 'handler'],
  endpoint: ['route', 'handler', 'url'],
  route: ['router', 'endpoint', 'path'],
  handler: ['handle'],
  handle: ['handler'],
  stream: ['streaming', 'streamable', 'sse'],
  streaming: ['stream', 'streamable', 'sse'],
  websocket: ['socket', 'ws'],
  socket: ['websocket', 'ws'],
  stateless: ['session'],
  upload: ['multipart', 'file', 'form'],
  email: ['mail', 'smtp'],
  mail: ['email', 'smtp'],
  parse: ['parser'],
  auth: ['authorization', 'authenticate', 'token', 'oauth'],
  schedule: ['cron', 'scheduler'],
  queue: ['job', 'worker'],
})

/** A fenced code block of Markdown. */
export const NEED_CODE_BLOCK = /(```|~~~)[^\n]*\n([\s\S]*?)\n\s*\1/g

/** What usage notes say when their sources lack the API: signatures or declarations missing, the need not shown. */
export const NEED_API_LACKING: readonly RegExp[] = Object.freeze([
  /\b(?:do|does|did)\s+not\s+(?:provide|show|give|include|state|document|list|specify|describe|cover)\b[^.\n]{0,100}\b(?:signatures?|types?|typings|api|declarations?|how)\b/i,
  /\b(?:signatures?|declarations?)\b[^.\n]{0,60}\b(?:not\s+(?:shown|given|provided|documented|available|stated)|missing|unknown|unavailable|unspecified)\b/i,
  /\bno\s+(?:exact\s+)?(?:typescript\s+)?(?:signatures?|declarations?|typings)\b/i,
  /\b(?:sources?|docs?|documentation|readme)\b[^.\n]{0,60}\b(?:don't|doesn't|never)\s+(?:show|cover|describe|document|explain)\b/i,
])

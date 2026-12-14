import { TEST_PROBE_TICKET_FILE } from '@owlmeans/viable-common'

// The probe wire as the template's api reads it (`sources/api/src/probe/consts.ts`). A target never
// imports the kit, nor the kit the target, so the names are restated here and must stay equal; the
// ticket's file name, which the executors write, is stated once in viable-common.

/** The authorization scheme a probe request names (the target compares it case-insensitively). */
export const PROBE_SCHEME = 'Probe'

/** The ticket's file name, in the api process's temp directory (viable-common's `TEST_PROBE_TICKET_FILE`). */
export const PROBE_TICKET_FILE = TEST_PROBE_TICKET_FILE

/** Set on every response the probe identity answered. */
export const PROBE_RESPONSE_HEADER = 'x-viable-probe'

/** Every probe person's profile id starts so. */
export const PROBE_PROFILE_PREFIX = 'email-otp:probe-'

/** Every probe organization starts so; `probe` alone is the default organization. */
export const PROBE_ENTITY_PREFIX = 'probe'

/** The organization a tenanted project's isolation checks act from. */
export const PROBE_OTHER_ENTITY = 'probe-other'

/** Every probe organization's key starts so — a real organization's key never does (the template's `PROBE_KEY_PREFIX`). */
export const PROBE_KEY_PREFIX = 'probekey'

/** The hex digits of the organization slug's sha-256 a probe organization's key carries after the prefix. */
export const PROBE_KEY_HASH_CHARS = 16

/** The shortest secret a ticket may carry. */
export const PROBE_MIN_SECRET_LENGTH = 32

/** Written for an absent organization or permission list. */
export const PROBE_NONE = '-'

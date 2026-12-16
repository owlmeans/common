import type { ServerConfig, ServerContext } from '@owlmeans/server-context'
import type { InitializedService } from '@owlmeans/context'
import { OtpChallengeOutcome } from './consts.js'

export interface ThrottleRule {
  limit: number
  windowSeconds: number
}

export interface ThrottleDecision {
  allowed: boolean
  retryAfter: number
}

/** Generic fixed-subject, sliding-window throttle service for server auth plugins. */
export interface AuthThrottleService extends InitializedService {
  consume: (key: string, rules: readonly ThrottleRule[], token?: string) => Promise<ThrottleDecision>
}

export interface OtpChallenge {
  id: string
  emailKey: string
  codeHash: string
}

export interface OtpChallengeStore extends InitializedService {
  issue: (challenge: OtpChallenge, ttlSeconds: number) => Promise<boolean>
  verify: (
    id: string, emailKey: string, codeHash: string, maxFailedAttempts: number
  ) => Promise<OtpChallengeOutcome>
  /**
   * Replace the code of a live challenge whose address matches, resetting its failed attempts and
   * keeping its expiry. `false` when the challenge is gone or names another address.
   */
  rewrite?: (id: string, emailKey: string, codeHash: string) => Promise<boolean>
}

export interface OtpConfig extends ServerConfig {
  otp?: {
    /** Alias of the registered MailerService. Defaults to MAILER_SERVICE. */
    mailerAlias?: string
    /** Alias of the Redis resource for code storage. Defaults to OTP_RESOURCE. */
    resourceAlias?: string
    /** Alias of an OtpChallengeStore. Defaults to OTP_CHALLENGE_STORE. */
    challengeStoreAlias?: string
    /** Optional AuthThrottleService alias. Omitted means no issuance throttle. */
    throttleAlias?: string
    /** Sliding-window limits applied together by the throttle service. */
    throttleRules?: readonly ThrottleRule[]
    /** Alias of the IdentityLinkingService. Defaults to AUTH_IDENTITY_LINKING. */
    identityAlias?: string
  }
}

export interface OtpContext<C extends OtpConfig = OtpConfig> extends ServerContext<C> {}


export interface OtpServiceOptions {
  /** Override the context's issuance rules. An empty list delegates throttling to the caller. */
  throttleRules?: readonly ThrottleRule[]
}

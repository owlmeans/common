/** The tokens one completed sign-in answers. */
export interface IamContractTokens {
  access_token: string
  id_token: string
}

/**
 * The provider the contract suite runs against — the mock here, the platform's integrated IAM in a
 * later stage. Sign-in is the target's own (a `login_hint` here, an e-mail code there).
 */
export interface IamContractTarget {
  issuer: string
  client: { id: string, secret: string }
  /** The client is tenanted (`users` or `operators`): its subjects act in organizations of their own. */
  tenanted: boolean
  /** One persona signed in for the client with these scopes. */
  signIn: (scope: string) => Promise<IamContractTokens>
  /** Stop what `open` started. */
  close?: () => Promise<void>
}

/** Opens the provider the suite runs against, once for the whole suite. */
export interface IamContractOpen {
  (): Promise<IamContractTarget>
}

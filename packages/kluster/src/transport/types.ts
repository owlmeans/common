import type { KubeConfig } from '@kubernetes/client-node'

export interface KlusterTransportOptions {
  /** How long one request may stay unanswered, in ms. */
  answerMs?: number
  /** How many times a read is asked before it is given up. */
  reads?: number
}

/** How the clients of one kubeconfig send their requests: every one of them ends, answered or not. */
export interface KlusterTransport {
  /**
   * Every API client this config makes from now on is held to an answer: the whole reply — headers and body — has to
   * arrive in time. A read nobody answered is asked again; a write is not, since it may have landed, and ends as
   * {@link KlusterAnswerLost}. A watch and a followed log stay open for as long as their caller reads them.
   */
  bind: (config: KubeConfig) => KubeConfig
}

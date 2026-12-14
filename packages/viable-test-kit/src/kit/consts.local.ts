/** Where the process's kit is held — global, so two copies of the module still share one kit. */
export const TEST_KIT_SLOT = Symbol.for('@owlmeans/viable-test-kit:kit')

/** Hosts a model URL may name for the fake to be served or reached in process. */
export const LOOPBACK_HOSTS: readonly string[] = Object.freeze(['127.0.0.1', 'localhost', '[::1]'])

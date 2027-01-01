/** The Kubernetes API left a request without an answer: whether a write landed is unknown. */
export class KlusterAnswerLost extends Error {
  constructor(readonly method: string, readonly path: string, readonly answerMs: number) {
    super(`The Kubernetes API did not answer ${method} ${path} in ${Math.round(answerMs / 1000)} s`)
    this.name = 'KlusterAnswerLost'
  }
}

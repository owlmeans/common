import type { TestCaseStatus } from '../types.js'

/** One element of a JUnit document, as the reader's tokenizer builds it. */
export interface XmlNode {
  name: string
  attrs: Map<string, string>
  children: XmlNode[]
  /** Its own character data, entities decoded, CDATA included. */
  text: string
}

/** The element tree of a document and the first fault met while reading it. */
export interface XmlTree {
  root: XmlNode
  fault?: string
}

/** How one case ended and the element that says so (`failure`, `error`). */
export interface CaseVerdict {
  status: TestCaseStatus
  result?: XmlNode
}

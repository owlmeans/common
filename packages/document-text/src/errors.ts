import { ResilientError } from '@owlmeans/error'
import { DocumentAddressReason, DocumentFailure, EmptyDocumentReason } from './consts.js'

/** The part of a message after the first `<failure>:` — it survives the wire with the message. */
const detailOf = (message: string, failure: DocumentFailure): string | undefined => {
  const mark = `document-text:${failure}:`
  const at = message.lastIndexOf(mark)

  return at < 0 ? undefined : message.slice(at + mark.length)
}

/** Every refusal of the package; `failure` says which. */
export class DocumentTextError extends ResilientError {
  public static override typeName: string = 'DocumentTextError'

  public readonly failure: DocumentFailure = DocumentFailure.Damaged

  constructor(message: string = 'error') {
    super(DocumentTextError.typeName, `document-text:${message}`)
  }
}

/** A format the package does not read: `detected` is the extension its bytes call for, when they name one. */
export class UnsupportedDocumentError extends DocumentTextError {
  public static override typeName: string = `${DocumentTextError.typeName}Unsupported`

  public override readonly failure: DocumentFailure = DocumentFailure.Unsupported

  constructor(message: string = 'unknown') {
    super(`${DocumentFailure.Unsupported}:${message}`)
    this.type = UnsupportedDocumentError.typeName
  }

  public get detected(): string | undefined {
    const detail = detailOf(this.message, DocumentFailure.Unsupported)
    return detail === 'unknown' ? undefined : detail
  }
}

/** A document locked with a password. */
export class EncryptedDocumentError extends DocumentTextError {
  public static override typeName: string = `${DocumentTextError.typeName}Encrypted`

  public override readonly failure: DocumentFailure = DocumentFailure.Encrypted

  constructor(message: string = 'error') {
    super(`${DocumentFailure.Encrypted}:${message}`)
    this.type = EncryptedDocumentError.typeName
  }
}

/** A document without words; `reason` tells a scan from an empty file. */
export class EmptyDocumentError extends DocumentTextError {
  public static override typeName: string = `${DocumentTextError.typeName}Empty`

  public override readonly failure: DocumentFailure = DocumentFailure.Empty

  constructor(message: string = EmptyDocumentReason.NoText) {
    super(`${DocumentFailure.Empty}:${message}`)
    this.type = EmptyDocumentError.typeName
  }

  public get reason(): EmptyDocumentReason {
    const detail = detailOf(this.message, DocumentFailure.Empty)
    return Object.values(EmptyDocumentReason).find(reason => reason === detail) ?? EmptyDocumentReason.NoText
  }
}

/** A file over a limit: `bytes`, `expanded`, `entries`. */
export class DocumentTooLargeError extends DocumentTextError {
  public static override typeName: string = `${DocumentTextError.typeName}TooLarge`

  public override readonly failure: DocumentFailure = DocumentFailure.TooLarge

  constructor(message: string = 'bytes') {
    super(`${DocumentFailure.TooLarge}:${message}`)
    this.type = DocumentTooLargeError.typeName
  }
}

/** Bytes that start as a known format and cannot be read as one. */
export class DamagedDocumentError extends DocumentTextError {
  public static override typeName: string = `${DocumentTextError.typeName}Damaged`

  constructor(message: string = 'error') {
    super(`${DocumentFailure.Damaged}:${message}`)
    this.type = DamagedDocumentError.typeName
  }
}

/** An address that gave no document. */
export class DocumentAddressError extends DocumentTextError {
  public static override typeName: string = `${DocumentTextError.typeName}Address`

  public override readonly failure: DocumentFailure = DocumentFailure.Address

  constructor(message: string = DocumentAddressReason.Unreachable) {
    super(`${DocumentFailure.Address}:${message}`)
    this.type = DocumentAddressError.typeName
  }

  public get reason(): DocumentAddressReason {
    const detail = detailOf(this.message, DocumentFailure.Address)?.split(':')[0]
    return Object.values(DocumentAddressReason).find(reason => reason === detail) ?? DocumentAddressReason.Unreachable
  }

  /** The HTTP status of a `status` refusal. */
  public get status(): number | undefined {
    const match = /:status:(\d+)$/.exec(this.message)
    return match != null ? Number(match[1]) : undefined
  }
}

ResilientError.registerErrorClass(DocumentTextError)
ResilientError.registerErrorClass(UnsupportedDocumentError)
ResilientError.registerErrorClass(EncryptedDocumentError)
ResilientError.registerErrorClass(EmptyDocumentError)
ResilientError.registerErrorClass(DocumentTooLargeError)
ResilientError.registerErrorClass(DamagedDocumentError)
ResilientError.registerErrorClass(DocumentAddressError)

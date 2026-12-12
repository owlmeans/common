import type { ConnectCreateBody, ConnectCreateWithChoiceBody, ConnectProjectStatus } from '@owlmeans/viable-common'

/** What a create tool sends on the create with the choice, before the choice and the stop are added. */
export interface ChosenCreateBody extends ConnectCreateBody, Pick<ConnectCreateWithChoiceBody, 'materials'> {}

/** A project a create tool made — on the create with the choice or the released create — and the body it sent. */
export interface ChosenCreate<B extends ChosenCreateBody> {
  status: ConnectProjectStatus
  body: B
}

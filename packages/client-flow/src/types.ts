
import type { LazyService } from '@owlmeans/context'
import type { FlowConfig, FlowModel, FlowProvider, FlowState, FlowTransition, FlowPayload } from '@owlmeans/flow'
import type { AbstractRequest } from '@owlmeans/entrypoint'
import type { ResourceRecord } from '@owlmeans/resource'
import type { ResolvedServiceRoute } from '@owlmeans/route'
import type { ClientResource } from '@owlmeans/client-resource'

export interface FlowService extends LazyService {
  supplied: Promise<boolean>

  flow: FlowModel | null

  state: () => Promise<FlowModel | null>

  resolvePair: () => ResolvePair

  config: () => FlowConfig

  begin: (slug?: string, from?: string) => Promise<FlowModel>

  load: (flow: string) => Promise<FlowModel>

  provideFlow: FlowProvider

  proceed: (req?: Partial<AbstractRequest>, dryRun?: boolean) => Promise<string>
}

export interface ResolvePair {
  resolve: (val: boolean) => void,
  reject: (err: Error) => void
}

export interface FlowClient {
  boot: (target: string | null, from?: string) => Promise<FlowClient>
  setup: (flow: FlowModel) => FlowClient
  flow: () => FlowModel
  service: () => ResolvedServiceRoute
  proceed: (transiation: FlowTransition, req?: Partial<AbstractRequest>) => Promise<void>
  persist: () => Promise<boolean>
}

export interface StateRecord extends ResourceRecord, FlowState {}

export interface StateResource extends ClientResource<StateRecord> {}

export interface SuspendedLandingRecord extends ResourceRecord {
  /** The entrypoint alias to navigate to once sign-in completes. */
  entrypoint: string
  /** The destination's path parameters (`/records/:id` → `{ id }`) — absent for a screen without any. */
  params?: Record<string, string>
  /** The flow's payload at the moment it was suspended — carried along as the destination's query. */
  query: FlowPayload
  expiresAt: number
}

/** Where a person lands once sign-in completes: a screen, its path parameters and its query. */
export interface SuspendedLanding {
  entrypoint: string
  /** The screen's path parameters — absent for a screen without any. */
  params?: Record<string, string>
  query: FlowPayload
}

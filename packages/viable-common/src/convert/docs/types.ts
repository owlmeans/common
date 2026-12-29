import type { ArchitectureCase, ConversionStage, StackFamily, StackId } from '../consts.js'

/** Where the per-story and per-seed conversion documents live in a target. */
export interface ConversionDocHelper {
  /** The restored story document of one story code. */
  conversionWorkcardDoc: (code: string) => string
  /** The description document of one carried seed. */
  conversionSeedDoc: (name: string) => string
  /** The carried seed data file itself. */
  conversionSeedData: (name: string, ext: string) => string
  /** The whole-file summaries of one top-level package, named by its document name. */
  conversionSummaryDoc: (name: string) => string
}

export interface ConversionDocMeta {
  version: number
  stage: ConversionStage
  updatedAt: string
}

export interface StackDocMeta extends ConversionDocMeta {
  stack: StackId
  family: StackFamily
  alternative?: StackId
  confidence: number
  confirmed: boolean
}

export interface HarnessDocMeta extends ConversionDocMeta {
  docs: number
  hasReadme: boolean
  hasAgents: boolean
  openapi: boolean
}

export interface TaxonomyDocMeta extends ConversionDocMeta {
  case: ArchitectureCase
  packages: number
  counts: Record<string, number>
  deviations: number
}

export interface AnalysisDocMeta extends ConversionDocMeta {
  name: string
  language: string
  entities: string[]
  flowSteps: number
}

export interface EstimateDocMeta extends ConversionDocMeta {
  stages: ConversionStage[]
  inputTokens: number
  outputTokens: number
}

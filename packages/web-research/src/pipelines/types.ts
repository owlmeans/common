import type { BaseCheckpointSaver } from '@langchain/langgraph'
import type { PipelineModel, PipelineRunStore } from '@owlmeans/agent'
import type { PipelineProgress } from '@owlmeans/agent-common'
import type { LlmSpectator, WebSearch } from '@owlmeans/llm'
import type { LlmReader, PageRenderer } from '@owlmeans/llm-reader'
import type { PackageInspector, PackageRepository } from '@owlmeans/package-inspector'
import type { ResearchModels } from '../models/types.js'
import type { InjectionSignalKind } from '../screen/consts.js'
import type { ResearchScreen } from '../screen/types.js'
import type { ResearchStore } from '../store/types.js'
import type { ResearchDeps, ResearchLimits } from '../types.js'
import type { DesignState } from './design/types.js'
import type { ImplementationState } from './implementation/types.js'
import type { PackagesState } from './packages/types.js'
import type { ProjectState } from './project/types.js'
import type { SkillState } from './skill/types.js'

/** Provider-hosted web search — exactly `@owlmeans/llm`'s `WebSearch['search']` (`llm.webSearch(alias)` is one). */
export interface ResearchSearch extends Pick<WebSearch, 'search'> {}

/**
 * Where a package repository's own documentation index pages are read raw — derived by a provider
 * adapter (`repositoryLocator.docsPages` of `@owlmeans/package-registry-npm`).
 */
export interface ResearchRepositoryDocs {
  /** Raw addresses of the repository's documentation index pages, most specific first; candidates — a page may not exist. */
  pages: (repository: PackageRepository) => string[]
}

/** One file of a package's own code, as the caller read it (its published archive, a checkout). */
export interface ResearchCodeFile {
  /** The path inside the package (`package.json`, `dist/index.d.ts`). */
  path: string
  text: string
  /**
   * The exports this file's text was excerpted for, when it holds the declarations matching the request's
   * `need` (verbatim, with their JSDoc examples) — read right after `package.json`, and rendered into the
   * notes as their own section.
   */
  matches?: string[]
}

export interface ResearchCodeRequest {
  name: string
  /** The release studied — the inspector's chosen one, else the latest. */
  version?: string
  /** What the package is needed for (the input's `need`): the declarations matching it come first. */
  need?: string
}

/**
 * A package's own code for the study — the caller extracts it (an integrity-checked archive). Return
 * its `package.json`, with a `need` the declarations matching it (`matches` set), then its type
 * declarations and entry source; the pipeline bounds what it reads (`maxCodeFiles`, `codeFileChars`,
 * `codeChars`; `package.json` first, then the need's declarations, then `.d.ts`).
 */
export interface ResearchCodeReader {
  files: (request: ResearchCodeRequest) => Promise<ResearchCodeFile[]>
}

/** The collaborators every research pipeline closes over. */
export interface ResearchWiring {
  models: ResearchModels
  store: ResearchStore
  /** Clones and crawls; its guard, proxies and injected fetch govern every request. */
  reader: LlmReader
  /** Absent: implementation research records `search-unavailable` and writes no report. */
  search?: ResearchSearch | null
  /** Handed to every web search (`WebSearchOptions.spectator`) — what bills and traces a search. */
  spectator?: LlmSpectator
  /** Required by `research:packages` (and `research:skill` without notes). */
  inspector?: PackageInspector | null
  /** Packages research reads the repository's `docs/` and `examples/` index pages through it; none read without it. */
  repositoryDocs?: ResearchRepositoryDocs | null
  /**
   * Packages research studies a package's code through it when its readme and docs are thin, or when they
   * do not show the input's `need`; never without it.
   */
  code?: ResearchCodeReader | null
  /** The model judgement over flagged sources; `makeResearchJudge(models)` is the shipped one. */
  screen?: ResearchScreen | null
  /** Renders a design bundle offline (borrowed, never closed). */
  renderer?: PageRenderer
  /** The signals that drop a source when no judge decides; `STRONG_SIGNAL_KINDS` by default. */
  strongSignals?: readonly InjectionSignalKind[]
  limits?: Partial<ResearchLimits>
  /** Where run rows live — without it a run is not resumable. */
  runs?: PipelineRunStore
  checkpointer?: BaseCheckpointSaver
  fatal?: (e: unknown) => boolean
  maxStateChars?: number
  trace?: (line: string) => void
  onProgress?: (progress: PipelineProgress) => void
}

/** Every research pipeline, built over one wiring. */
export interface ResearchPipelines {
  implementation: PipelineModel<ImplementationState, ResearchDeps>
  project: PipelineModel<ProjectState, ResearchDeps>
  design: PipelineModel<DesignState, ResearchDeps>
  packages: PipelineModel<PackagesState, ResearchDeps>
  skill: PipelineModel<SkillState, ResearchDeps>
}

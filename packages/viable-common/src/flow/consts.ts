export const FLOW_SCHEMA_VERSION = 1

export enum FlowNodeKind {
  /** One synaptic agent. */
  Synapse = 'synapse',
  /** A deterministic step, the engine's or the host's. */
  Operation = 'operation',
  /** Another flow, as a child run. */
  Flow = 'flow',
  /** A flow per element of a list. */
  Each = 'each',
  /** Several flows at once. */
  Parallel = 'parallel',
  /** A flow an orchestrator composed at run time. */
  Compose = 'compose',
}

/** Where a transition may end a flow. */
export enum FlowEnd {
  Done = '$done',
  Fail = '$fail',
  /** Wait for a person, with the outcome's reason as the question. */
  Park = '$park',
}

/**
 * On an edge: any outcome no earlier edge took — except `failed`. A step that broke is taken by an edge that names
 * `failed`, or it fails the run: an error never goes on unseen.
 */
export const ANY_OUTCOME = '*'

/** Where a value comes from — the classification the Research panel shows. */
export enum BindingSource {
  /** The engine's own: role, skills, stack, blueprint and case guidance. */
  Permanent = 'permanent',
  Project = 'project',
  Card = 'card',
  /** An earlier step of the same flow. */
  Step = 'step',
  /** What the flow was started with. */
  Input = 'input',
  /** The run: its language, its trigger, its mode. */
  Run = 'run',
  /** The element of the list the flow runs for. */
  Item = 'item',
  Const = 'const',
}

export enum ConditionOp {
  Eq = 'eq',
  Ne = 'ne',
  In = 'in',
  /** The list or the object holds the value. */
  Has = 'has',
  Empty = 'empty',
  Gt = 'gt',
  Lt = 'lt',
}

export enum EachMode {
  Serial = 'serial',
  Parallel = 'parallel',
}

/**
 * Every flow of the engine by alias. A flow the platform starts keeps the alias its runs have always had: run
 * families, billing purposes and connector status read it.
 */
export enum ViableFlow {
  ProjectDraft = 'vib:project:draft',
  ProjectStructure = 'vib:project:structure',
  DraftLook = 'vib:project:draft:look',
  DraftPlan = 'vib:project:draft:plan',
  ProjectInit = 'vib:project:init',
  ProjectRequest = 'vib:project:request',
  ProjectAdvise = 'vib:project:advise',
  /** A change on a person's word, without a card. */
  ProjectChange = 'vib:project:change',
  ProjectRepair = 'vib:project:repair',
  ProjectAppsChange = 'vib:project:apps:change',
  ProjectKitApply = 'vib:project:kit:apply',
  ProjectRename = 'vib:project:rename',
  /** One change of the apps, or of the name, that a request asked for. */
  ProjectReshape = 'vib:project:reshape',
  ProjectScaffold = 'vib:project:scaffold',

  ConvertIntake = 'vib:project:convert:intake',
  ConvertAnalysis = 'vib:project:convert:analysis',
  ConvertExtraction = 'vib:project:convert:extraction',
  ConvertImplementation = 'vib:project:convert:implementation',

  CardDesign = 'vib:card:design',
  StoryDevelop = 'vib:story:develop',
  SpecDevelop = 'vib:spec:develop',
  WorkRun = 'vib:work:run',
  TaskRun = 'vib:task:run',
  CardTest = 'vib:card:test',
  CardFix = 'vib:card:fix',
  /** What would close the gaps a run left, and what only the person may decide. */
  CardPropose = 'vib:card:propose',
  CardReview = 'vib:card:review',
  CardFormat = 'vib:card:format',
  CardRequirements = 'vib:card:requirements',
  CardAssist = 'vib:card:assist',
  CardsAssign = 'vib:cards:assign',
  CardsOrder = 'vib:cards:order',

  MaterialsIntake = 'vib:materials:intake',
  MaterialsLinks = 'vib:materials:links',
  MaterialsAmend = 'vib:materials:amend',
  MaterialsDesign = 'vib:materials:design',
  PackageResearch = 'vib:package:research',

  DesignStrict = 'vib:design:strict',
  DesignComposed = 'vib:design:composed',
  DesignAmend = 'vib:design:amend',
  DesignLook = 'vib:design:look',
  DesignArchitecture = 'vib:design:architecture',
  DevelopStrict = 'vib:develop:strict',
  DevelopComposed = 'vib:develop:composed',
  /** The two sides of one app brought together. */
  DevApp = 'vib:dev:app',
  /** What every app shares on the server, then each app's own endpoints. */
  DevBackend = 'vib:dev:backend',
  DevApi = 'vib:dev:api',
  /** Every app's web. */
  DevWeb = 'vib:dev:web',
  DevFrontend = 'vib:dev:frontend',
  TestOne = 'vib:test:one',
  Educate = 'vib:educate',
}

/** What the alias of a flow composed at run time ends with. */
export const COMPOSED_FLOW_SUFFIX = '~route'

/** The nodes a frame may enter before it is taken for a runaway. */
export const FLOW_VISITS_MAX = 200

/**
 * The blueprint the platform ships and every project uses until something says otherwise.
 *
 * A string rather than an enum: a blueprint may be registered by a consumer, and an enum would
 * make the platform's own list the closed set of everything that can exist — which is the shape
 * this whole abstraction was introduced to remove.
 */
export const DEFAULT_STACK_ID = 'owlmeans-fullstack-ts'

/** Recorded on a project so a later run knows which blueprint drew it. */
export const STACK_META_KEY = 'blueprint'

/**
 * WHICH KIND of product is being built on a blueprint.
 *
 * A blueprint says what the STACK is — the language, the framework, the topology, the seeds. A
 * case says what is being built ON it, and that is a different question with different consumers:
 * the analyst framing the brief, the architect deciding whether a story needs a queue, the coder
 * choosing which packages it may import.
 *
 * Deliberately NOT a second blueprint. Everything a case has to say is already a blueprint field,
 * so a case is a PATCH and the resolution order stays base → case → per-run overrides. That is
 * also why adding one is a data change: nothing reads `Blueprint` except the case table
 * (`BLUEPRINTS` in `@owlmeans/viable`) and the prompt that classifies a project into it.
 */
export enum Blueprint {
  /** A web application whose every feature fits inside a request. No queue, no worker, no agents. */
  Web = 'web',
  /** A web application with work that genuinely belongs off the request path. */
  Scalable = 'scalable',
  /** The product's value comes from ordered, deterministic model-driven steps. */
  AiPipeline = 'ai-pipeline',
  /** The product's value comes from an agent that decides its own path through tools. */
  AiAgent = 'ai-agent',
  /** A browser game: a three.js scene with an ordinary React interface over it. */
  Game = 'game',
  /**
   * Work management: the product's core is records of work people create and move through
   * statuses or a pipeline, built on the planning packages. Single organization.
   */
  WorkManagement = 'work-management',
  /**
   * Work management whose audiences work inside many organizations. Never classified directly:
   * code picks it from {@link WorkManagement} when the project's tenancy decision has a flag on.
   */
  WorkManagementTenanted = 'work-management-tenanted',
  /**
   * A chat bot: the product's core is a bot INSIDE a named messaging platform (a platform id) that
   * reacts to messages by stated rules. The plumbing is stock (`@owlmeans/bot`, `server-bot`,
   * `web-bot`: connections, the hook, the activity log); generation writes the product's OWN
   * keyword-group records and screens, where the stock panels live, and the handler that matches a
   * message against those records and acts.
   */
  Bot = 'bot',
  /**
   * A chat bot whose reply or verdict a language model writes, optionally pre-filtered by the
   * product's own keyword groups, whose instructions the model is given.
   */
  AiBot = 'ai-bot',
}

/**
 * How a game is played, which decides who owns its state.
 *
 * Recorded beside the case rather than folded into it, because it changes nothing about the
 * dependencies and everything about where the logic goes. `OnlineTurn` is the default for
 * anything multiplayer unless the brief plainly asks for live play — it is the shape that
 * actually builds, and it needs no socket, no tick loop and no reconciliation.
 */
export enum GameKind {
  Casual = 'casual',
  OnlineTurn = 'online-turn',
  OnlineLive = 'online-live',
}

/**
 * Which kind of work a work-management product keeps — read by the planning kit and the analysis.
 *
 * Recorded beside the case on the project card (`fields.workKind`), like {@link GameKind}: it
 * changes no dependency, only which ready-made card types and flows the product starts from.
 */
export enum WorkKind {
  /** Projects broken into tasks or issues moved across stages to done. */
  Project = 'project',
  /** Leads, contacts, accounts and opportunities through a sales pipeline. */
  Crm = 'crm',
  /** Requests become tickets assigned to agents and worked to resolution. */
  ServiceDesk = 'service-desk',
  /** Items and stock across locations; orders and movements through fulfilment stages. */
  Inventory = 'inventory',
  /** Candidates and applications through a hiring workflow per opening. */
  Recruiting = 'recruiting',
  /** Jobs dispatched to field workers and tracked to completion. */
  FieldService = 'field-service',
  /** Requests, approvals or cases through a defined multi-step process. */
  Process = 'process',
}

/**
 * What a bot is FOR — decides the {@link BotKitAction}s its keyword groups offer, its main flow and
 * its agent's role. Recorded beside the case on the project card (`fields.botKit`), like
 * {@link WorkKind}. The keyword groups are the product's OWN records (a type generation designs).
 */
export enum BotKit {
  /** The product's keyword groups delete, warn, mute or ban (plus commands such as `/report`). */
  Moderation = 'moderation',
  /** The product's keyword groups answer with a fixed text, or the agent writes the answer. */
  Support = 'support',
  /** A matching message becomes a request record of the product, confirmed back to the sender. */
  Intake = 'intake',
}

/**
 * A capability a project may be GRANTED beyond its blueprint — keys only, carried on
 * `StackRef.grants` and the project card's `fields.capabilities`.
 *
 * The blueprint SPECIALIZES a product; it never limits what one may do. A requirement the blueprint
 * does not cover (a work-management product answering a question with a model, a report sent every
 * night) is recognised per card and granted one of these. What a key turns on — flags, dependencies,
 * skills — is the library's grant table (`@owlmeans/viable`), unioned into the resolved stack and
 * never replacing what the blueprint set. A wire value: a key is never renamed or removed.
 */
export enum CapabilityGrantKey {
  /** One bounded model call through the target's `lib/llm.ts` — a question answered, a draft, a report. */
  Model = 'model',
  /** Model-driven tool loops and pipelines, always run from a job — implies `model`, the queue and the worker. */
  Agents = 'agents',
  /** A broker and its worker: work off the request path. */
  Queue = 'queue',
  /** Work the broker produces on its own, on a schedule — rides on the queue. */
  Schedule = 'schedule',
  /** The pod-local key/value store: TTL, locks, counters, fan-out. */
  Kv = 'kv',
  /** Files a person uploads and the app keeps: resumable uploads into the S3-compatible storage. */
  Files = 'files',
  /** An external system the app signs in to and calls on a person's behalf (OAuth). */
  Integration = 'integration',
  /** Another program calls the app's API with a token of its own — no person at the keyboard. */
  MachineAuth = 'machine-auth',
  /** A document the app publishes at a fixed public address — read by anyone, written by the app. */
  PublicDocument = 'public-document',
  /** Taking money: a checkout, a subscription or a purchase, and the webhook that confirms it. */
  Payment = 'payment',
  /**
   * Records of work people create and move through statuses — the planning mount and a starter kit of card
   * types and flows (`fields.workKind` names the kit). The work-management cases stage it; any other project
   * gains it by this grant, after a question that settles which kind of work it keeps.
   */
  Planning = 'planning',
  /**
   * A chat bot inside a messaging platform — the bot family (the contract, its server runtime, its panels and a
   * platform plugin; `fields.botPlatforms` and `fields.botKit` name the platform and what the bot is for). The
   * bot cases stage it; any other project gains it by this grant, after a question that settles both.
   */
  Bot = 'bot',
  /**
   * The text inside a document file read (PDF, Word, OpenDocument, RTF, HTML, Markdown — an upload or the file
   * behind an address), and PDF files written — implies `files`.
   */
  Documents = 'documents',
  /**
   * Sound and video files worked on (converted, cut, joined, a picture taken out), pictures resized — implies `files`.
   * Its programs come from the environment, so a project gains it only where the servers carry them.
   */
  Media = 'media',
}

/**
 * What a bot kit's handler does with a message — the product vocabulary of a bot, not a platform's:
 * `delete`, `mute`, `ban` and `reply` are the platform actions of the same name, `warn` is a reply to
 * the sender, `record` writes the product's request record, `agent` asks the product's agent.
 */
export enum BotKitAction {
  Delete = 'delete',
  Warn = 'warn',
  Mute = 'mute',
  Ban = 'ban',
  Reply = 'reply',
  Record = 'record',
  Agent = 'agent',
}

/**
 * @deprecated The messaging platforms a bot product lived on, verbatim as the 0.1 contract named them
 * — kept only so code written against that enum still compiles. A platform is a string id now
 * (`fields.botPlatforms`), owned by its plugin package; the platforms a deployment supports reach a
 * consumer through the blueprint catalogue (`SupportedBlueprint.botPlatforms`), never through
 * this enum. New code compares string ids.
 */
export enum BotPlatform {
  Telegram = 'telegram',
  WhatsApp = 'whatsapp',
  Discord = 'discord',
  Slack = 'slack',
}

/**
 * What a bot platform id on a project card may look like (`fields.botPlatforms[]`) — a lower-case
 * path segment, a letter first: the same rule the bot contract applies to its platform ids.
 */
export const BOT_PLATFORM_ID_FORMAT = '^[a-z][a-z0-9-]{0,31}$'

/** The most platforms one project card names (`fields.botPlatforms`). */
export const BOT_PLATFORMS_MAX = 8

/** The longest case quote a project card keeps (`fields.caseQuote`) — one sentence, generously. */
export const CASE_QUOTE_MAX = 1024

/**
 * The layers, lowest first. A higher layer's value replaces the same key from a lower one.
 *
 * The ordering is the point: `technology` overrides everything, because a change of language
 * invalidates every template, prompt and package below it. Nothing today has more than one
 * technology — the ladder exists so that adding one is a data change. `experience` is last and
 * optional: it shares no key with the five build layers, so its place decides nothing today.
 */
export enum StackLayer {
  Technology = 'technology',
  Framework = 'framework',
  Template = 'template',
  CreateApp = 'create-app',
  Packages = 'packages',
  Experience = 'experience',
}

export const STACK_LAYER_ORDER: StackLayer[] = [
  StackLayer.Technology,
  StackLayer.Framework,
  StackLayer.Template,
  StackLayer.CreateApp,
  StackLayer.Packages,
  StackLayer.Experience,
]

/**
 * How strongly a product of this kind wants a LANDING GATE — the working entry into the key
 * end-user workflow drawn on the guest home, where a guest starts before signing in.
 *
 * A PRIOR handed to the model that decides, never the decision itself: `Encourage` still lets it
 * answer "no gate" for a product with no end-user step a guest could begin, and `Discourage` still
 * lets it choose one when the specification plainly describes such a step.
 */
export enum LandingGatePreference {
  /** Most products of this kind have a first-value step a guest can begin — look for it. */
  Encourage = 'encourage',
  /** Neutral: decide from the specification alone. */
  Allow = 'allow',
  /** Products of this kind rarely have one — choose a gate only when the specification asks. */
  Discourage = 'discourage',
}

export enum StackPatchKind {
  /** Deep-merge a JSON document — the manifests, the tsconfigs. */
  JsonMerge = 'json-merge',
  /** Rewrite the `<head>` of an HTML document from the project's identity. */
  HtmlHead = 'html-head',
  /** Write a document composed from the project's identity. */
  Compose = 'compose',
}

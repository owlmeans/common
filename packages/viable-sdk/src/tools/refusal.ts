import { ResilientError } from '@owlmeans/error'
import { AGENT_NOT_RUNNING_MARKER, ConnectConfirmationRequired, ConnectConsentRequired, ConnectOutOfCredits, WORKCARD_BATCH_ACTIVE_MARKER, WORKCARD_BATCH_EMPTY_MARKER, type ConnectConfirmation } from '@owlmeans/viable-common'
import { settingsHelper } from './settings.js'
import {
  BATCH_LOCKED_REFUSALS, CAPABILITY_LABELS, CHANGE_GATE, DESIGN_REPAIR_BLOCKED_LEAD, DESIGN_REPAIR_UNRESOLVED_LEAD, LIMIT_EXHAUSTED_FIELDS, PROJECT_REPAIR_BROKEN_LEAD,
  MARKER_SHAPE, MODERATION, PROTECTED_FILE_DETAIL, RETYPE_REFUSALS, SPEC_FLOOR_CREDITS, SPEC_GATE, STACK_FRAME,
} from './consts.local.js'
import { CHOICE_ISSUE_WORDS, STRUCTURE_ADVICE_COST, STRUCTURE_AGREEMENT_REQUIRED, STRUCTURE_UNSUPPORTED_SUBMISSION } from './structure/consts.local.js'
import { UNKNOWN_REFUSAL, UNPHRASED_REFUSAL } from './consts.js'
import type { RefusalPhrase } from './types.js'
import type { RefusalHelper } from './refusal/types.js'

export const createRefusalHelper = (): RefusalHelper => {
  /** The last day a purchase can still be withdrawn from — the day before its EXCLUSIVE deadline. */
  const lastDayOf = (deadline: Date | undefined): string | null => deadline != null && !Number.isNaN(deadline.getTime())
    ? new Date(deadline.getTime() - 1).toISOString().slice(0, 10)
    : null

  const consentRequiredPhrase = (url: string, deadline?: Date): string => {
    const until = lastDayOf(deadline)

    return 'Nothing was started. This organization bought credits less than 14 days ago, and under EU'
      + ' consumer rules the platform may only start using them once a person has expressly asked it'
      + ` to (until then the purchase can still be withdrawn from${until != null ? `, up to ${until}` : ''}).`
      + ` Ask the user to open ${url !== '' ? url : 'Billing in the OwlMeans web application'}`
      + ' and confirm there in the browser. Do not retry this call automatically — call it again only'
      + ' after the user says they have confirmed.'
  }

  /** Credits as a person reads them: whole, with thousands separators. Never money. */
  const creditsOf = (credits: number): string => Math.round(Math.max(0, credits)).toLocaleString('en-US')

  /** Where a conversion stage's estimate would come from, in the order the ledger spends it. */
  const splitOf = (fields: ConnectConfirmation): string => {
    const parts = [
      ...(fields.fromAllowance > 0 ? [`${creditsOf(fields.fromAllowance)} from the conversion limit`] : []),
      ...(fields.fromCreditLimits > 0 ? [`${creditsOf(fields.fromCreditLimits)} from the organization's credit limits`] : []),
      ...(fields.moneyUsd > 0 ? [`$${fields.moneyUsd.toFixed(2)} of topped-up credits`] : []),
    ]

    return parts.length > 0 ? parts.join(', ') : 'nothing from any balance yet'
  }

  const confirmationRequiredPhrase = (fields: ConnectConfirmation, retry?: string): string => {
    const limited = fields.cap > 0
    const said = ['Nothing was started.']
    if (fields.action === 'structure-advise') {
      said.push(STRUCTURE_ADVICE_COST)
    } else if (fields.action === 'convert-proceed') {
      said.push(`The next conversion stage is estimated at about ${creditsOf(fields.estimate)} credits: ${splitOf(fields)}.`)
      said.push(limited
        ? `Conversion limit: ${creditsOf(fields.spent)} of ${creditsOf(fields.cap)} credits used,`
          + ` ${creditsOf(fields.cap - fields.spent)} left (updated shortly after each stage).`
        : 'No plan conversion covers this conversion, so it has no conversion limit: every stage is paid'
          + ' from the organization\'s credit limits first, then from topped-up credits.')
    } else {
      said.push(limited
        ? 'This conversion would use the project conversion the plan includes: its AI work is free up to'
          + ` ${creditsOf(fields.cap)} credits (the conversion limit). If it needs more, the rest is paid from`
          + ' the organization\'s credit limits first, then from topped-up credits, and every stage shows'
          + ' its estimate and asks again before it spends any of them.'
        : 'This conversion is paid from the organization\'s credit limits first, then from topped-up'
          + ' credits, and every stage shows its estimate first.')
      if (fields.estimate > 0) {
        said.push(`Its first stage is estimated at about ${creditsOf(fields.estimate)} credits: ${splitOf(fields)}.`)
      }
    }
    said.push('Tell the user exactly this and ask whether to go ahead. Only after they agree, call'
      + ` ${retry ?? 'this tool again with the same arguments and "confirm": true'} — never send confirm: true on`
      + ' your own.')

    return said.join(' ')
  }

  const unconfirmedConversionPhrase = (retry: string): string =>
    'Nothing was started: the platform waits for the user\'s go-ahead. A conversion step is refused like'
    + ' this when it would use the project conversion the plan includes (its AI work is free up to the'
    + ' conversion limit) or spend the organization\'s credit limits or topped-up credits; conversion_status'
    + ` shows the stage estimates. Tell the user and ask; only after they agree, call ${retry}. If that call is`
    + ' refused the same way again, the organization bought credits less than 14 days ago and a person must'
    + ' first confirm in Billing in the OwlMeans web application, in the browser — do not retry until they say'
    + ' they did.'

  const unconfirmedAdvicePhrase = (retry: string): string =>
    'Nothing was started: the platform waits for the user\'s go-ahead. An advice round is refused like this when'
    + ' it would spend the organization\'s credits — the plan\'s allowance for the project does not cover it. Tell'
    + ` the user and ask; only after they agree, call ${retry}. If that call is refused the same way again, the`
    + ' organization bought credits less than 14 days ago and a person must first confirm in Billing in the'
    + ' OwlMeans web application, in the browser — do not retry until they say they did.'

  const capabilityRequiredPhrase = (params: string): string => {
    const named = params.split('|').map(param => param.trim()).filter(param => param !== '')
      .map(param => CAPABILITY_LABELS[param] ?? param)

    return `Nothing was changed: this needs ${named.length > 0 ? named.join(' or ') : 'a feature'} that the`
      + ' organization\'s plan does not include. Tell the user; the plan is changed in Billing in the'
      + ' OwlMeans web application, and nothing you do here unlocks it.'
  }

  const limitExhaustedPhrase = (packed: string): string => {
    const match = LIMIT_EXHAUSTED_FIELDS.exec(packed.trim())
    if (match == null) {
      return 'Nothing was started: one of the plan\'s limits has no room left. Tell the user; they free'
        + ' one up or change the plan in Billing in the OwlMeans web application.'
    }
    const [, key = '', used = '0', limit = '0', resets] = match
    const renews = resets != null && !Number.isNaN(new Date(resets).getTime())
      ? `, renewed on ${new Date(resets).toISOString().slice(0, 10)}` : ''

    return `Nothing was started: the plan's ${key.replace(/-/g, ' ')} limit is used up (${used} of ${limit}${renews}).`
      + ' Tell the user; they free one up or change the plan in Billing in the OwlMeans web application.'
  }

  /**
   * A balance refusal, said for the gate it met: the organization in debt (no new work until the next
   * top-up settles it), a spec or a feature (the 100,000-credit floor, or a spec's free implementation of
   * the month on the Pro plan), an improvement or a task (a positive balance), anything else as before.
   */
  const outOfCreditsPhrase = (e: ConnectOutOfCredits): string => {
    const topUp = `Ask the user to top up here: ${e.topUpUrl} — then retry.`
    if (e.balanceUsd < 0) {
      return 'Nothing was started: the organization is in debt — work that kept going after its credits ran out'
        + ` left $${(-e.balanceUsd).toFixed(2)} to settle, and no new work starts until a top-up settles it. ${topUp}`
    }
    if (e.gate === SPEC_GATE) {
      return `Nothing was started: a spec or a feature needs at least ${creditsOf(SPEC_FLOOR_CREDITS)} credits (about`
        + ` $${e.requiredUsd.toFixed(2)}) to start, and the account has $${e.balanceUsd.toFixed(2)}. A spec is also covered`
        + ' by the Pro plan\'s one free spec implementation of the month — already used, or not in this plan (the Free'
        + ` plan has none). ${topUp}`
    }
    if (e.gate === CHANGE_GATE) {
      return 'Nothing was started: an improvement or a task needs a positive balance to start, and the account has'
        + ` $${e.balanceUsd.toFixed(2)}. ${topUp}`
    }

    return `Not enough balance to do this — it needs about $${e.requiredUsd.toFixed(2)} and the account has `
      + `$${e.balanceUsd.toFixed(2)} left. Nothing was started. ${topUp}`
  }

  /** What follows `marker` in a refusal's message, or `null` when the message does not carry it. */
  const detailOf = (message: string, marker: string): string | null => {
    const at = message.indexOf(marker)

    return at < 0 ? null : message.slice(at + marker.length).trim()
  }

  const personRefusalPhrase = (e: unknown, retry?: string): string | null => {
    if (e instanceof ConnectOutOfCredits) {
      return outOfCreditsPhrase(e)
    }
    if (e instanceof ConnectConsentRequired) {
      return consentRequiredPhrase(e.consentUrl, e.deadline)
    }
    if (e instanceof ConnectConfirmationRequired) {
      return confirmationRequiredPhrase(e, retry)
    }
    const message = refusalMessage(e)
    const capability = detailOf(message, 'capability-required:')
    if (capability != null) {
      return capabilityRequiredPhrase(capability)
    }
    const limit = detailOf(message, 'limit-exhausted:')
    if (limit != null) {
      return limitExhaustedPhrase(limit)
    }

    return null
  }

  /** `<gate>:<deadline epoch ms | 0>:<encodeURIComponent(url)>` — `ConnectConsentRequired`'s packed body. */
  const consentDetail = (detail: string): { url: string, deadline?: Date } => {
    const [, ms = '0', encoded = ''] = detail.split(':')
    let url = encoded
    try {
      url = decodeURIComponent(encoded)
    } catch { /* keep it as it came */ }
    const at = Number(ms)

    return { url, ...(Number.isFinite(at) && at > 0 ? { deadline: new Date(at) } : {}) }
  }

  /** ` (detail)`, or nothing at all: a phrase must read as a sentence when there is no detail. */
  const aside = (detail: string): string => detail !== '' ? ` (${detail})` : ''

  /** `blueprint-unknown,case-required` → the tools' words for each, an unknown code as it came. */
  const choiceIssuesOf = (codes: string): string => codes.split(',').map(code => code.trim()).filter(code => code !== '')
    .map(code => CHOICE_ISSUE_WORDS[code] ?? code).join('; ')

  const refusals: RefusalPhrase[] = [
    // ── The connector itself is not signed in ───────────────────────────────────────────────────
    // The detail is `<url> <code>`; the code is absent when no device sign-in is pending yet.
    {
      marker: 'oauth:sign-in-required:',
      phrase: detail => {
        const [url = '', code = ''] = detail.split(/\s+/)

        return 'You are not signed in to Viable. Ask the person to open'
          + ` ${url}${code !== '' ? ` and enter the code ${code}` : ''} and approve the connection with their`
          + ' OwlMeans account (a browser has been opened for them where one could be). Then call this tool'
          + ' again — nothing else needs configuring, and the code stays valid for ten minutes.'
      },
    },
    {
      marker: 'oauth:token-rejected:',
      phrase: variable => `The token in ${variable !== '' ? variable : 'the environment'} was refused —`
        + ' it is expired or was revoked. It was not replaced: signing in as somebody else behind the'
        + ' person\'s back is not something this server does. Ask them to unset it to sign in with a'
        + ' browser, or to export a fresh token.',
    },
    {
      marker: 'api:auth:guard:auth-token',
      phrase: () => 'The platform did not accept the access token this server presented — it is expired,'
        + ' or was revoked in Settings. A token from ~/.owlmeans has been forgotten, so the next call'
        + ' starts a browser sign-in; call this tool again.',
    },

    // ── A conversion refused by the platform ────────────────────────────────────────────────────
    {
      marker: 'conversion:unsupported:monorepo',
      phrase: paths => 'This repository points at code that is not inside it — a git submodule, or a'
        + ' workspace package that lives elsewhere. Converting needs everything in one repository.'
        + (paths !== '' ? `\nunlinked: ${paths}` : ''),
    },
    {
      marker: 'conversion:unsupported:bad-origin-url',
      phrase: url => 'That is not a repository address the platform can clone. Give the repository\'s'
        + ' own address, in the form https://github.com/owner/repository.'
        + (url !== '' ? `\ngiven: ${url}` : ''),
    },
    {
      marker: 'conversion:unsupported:not-linked',
      phrase: () => 'The platform has no way to read that repository: no GitHub connection is'
        + ' recorded for this project, or its access was revoked. The user connects it in the web'
        + ' application, and the conversion is started again afterwards.',
    },
    {
      marker: 'conversion:unsupported:no-origin',
      phrase: () => 'This project was generated by the platform rather than imported, so there is'
        + ' nothing to convert. develop_story is what changes a generated project.',
    },
    {
      marker: 'conversion:unsupported:not-convertible',
      phrase: () => 'The intake refused this origin: a conversion needs an application with source'
        + ' code it can read, not an empty repository, a documentation site or a bundle of binaries.'
        + ' check_convertible carries the reasons it gave.',
    },
    {
      marker: 'conversion:unsupported:',
      phrase: reason => `This origin cannot be converted${aside(reason)}, and no retry changes that.`
        + ' check_convertible carries the reasons.',
    },
    {
      marker: 'conversion:stage:',
      phrase: asked => `That decision is not available from where the conversion stands${aside(asked)}.`
        + ' Call conversion_status for the stage it is on and the decision it takes now.',
    },
    {
      marker: 'conversion:clone-failed:',
      phrase: () => 'The origin\'s sources could not be fetched. Check the repository still exists and'
        + ' that the project\'s GitHub connection still reaches it, then'
        + ' proceed_conversion { "decision": "retry" }.',
    },
    {
      marker: 'conversion:purge-in-place',
      phrase: () => 'Nothing to purge: the original sources are the project itself (an in-place'
        + ' repair). It was converted where it stood rather than rebuilt beside a filed-away copy,'
        + ' so there is no __viable_converted/ to delete and nothing has been removed.',
    },
    {
      marker: 'conversion:publish-origin',
      phrase: () => 'That would publish onto the repository this project was imported FROM, and its'
        + ' original sources are still on the volume — the push would write over the user\'s own'
        + ' code. purge_origin first, or publish to a different repository.',
    },
    {
      marker: 'conversion:relocate-declined',
      phrase: () => 'The conversion builds the new application around the existing code, which means'
        + ' moving that code one level down into __viable_converted/; nothing is deleted. The move'
        + ' was declined, so the conversion stopped here. Start it again and answer yes when it asks.',
    },

    // ── A conversion refused by the converter itself, usually reaching a parent on a failed run ──
    {
      marker: 'viable-converter:not-convertible:',
      phrase: reason => `The origin is not an application this platform can convert${aside(reason)}.`,
    },
    {
      marker: 'viable-converter:unsupported-stack:',
      phrase: stack => `The origin is built on a stack this converter carries no knowledge of${aside(stack)}.`
        + ' Nothing retries into a stack it cannot read.',
    },
    {
      marker: 'viable-converter:unlinked:',
      phrase: paths => 'The origin depends on code that is not inside it, so there is no one tree to'
        + ' convert.' + (paths !== '' ? `\nunlinked: ${paths}` : ''),
    },
    {
      marker: 'viable-converter:stage-order:',
      phrase: asked => `A conversion stage was asked for out of order${aside(asked)}.`
        + ' conversion_status says which one comes next.',
    },
    {
      marker: 'viable-converter:capability:',
      phrase: name => `The conversion needs something this deployment does not provide${aside(name)}.`
        + ' Nothing the parent agent does changes that; report it.',
    },
    {
      marker: 'viable-converter:too-large:',
      phrase: bytes => 'The origin is larger than a conversion reads'
        + (bytes !== '' ? ` (${bytes} bytes)` : '') + '.'
        + ' Convert a sub-project of it, or bring in a smaller tree.',
    },
    {
      marker: 'viable-converter:taxonomy-missing',
      phrase: () => 'This step needs what the ANALYSIS stage records, and the volume holds none of'
        + ' it. Run that stage first — proceed_conversion { "decision": "analyze" }.',
    },
    {
      marker: 'viable-converter:stack-missing',
      phrase: () => 'This step needs what the INTAKE stage records about the stack, and the volume'
        + ' holds none of it. The intake is what convert_project runs.',
    },
    {
      marker: 'viable-converter:origin-missing',
      phrase: () => 'The origin\'s sources are not on the volume: the stage that brings them in has'
        + ' not run. convert_project starts it.',
    },
    {
      marker: 'viable-converter:origin-purged',
      phrase: () => 'The original sources were deleted by purge_origin and this needs them. A purge'
        + ' cannot be undone.',
    },

    // ── What the platform refuses to build, whatever asked for it ────────────────────────────────
    {
      marker: 'content-refused:',
      phrase: category => 'The platform will not build this: it describes an application for '
        + (MODERATION[category] ?? 'something the platform does not host') + '.'
        + ' The refusal is about the SHAPE of the product, never its sector — say so to the user;'
        + ' re-sending the same description is refused the same way.',
    },
    {
      marker: 'reserved-name:',
      phrase: brand => (brand !== ''
        ? `"${brand}" is another company's name`
        : 'That name belongs to another company')
        + ', and a project name becomes part of its public web address. Choose a name of the user\'s'
        + ' own — the product may still work with that company.',
    },
    {
      marker: 'target-integrity:',
      // A write or delete of a protected file (`<path> is part of … and cannot be edited`) is a
      // refusal of that ONE file; anything else is the whole tree failing the shape check.
      phrase: files => files.endsWith(PROTECTED_FILE_DETAIL)
        ? `${files}: it decides how the project is built and started, so neither write_file nor`
          + ' delete_file may change it. Describe the change to modify_project instead, if it is needed at all.'
        : 'The files in this project are not a Viable application, so nothing will be'
          + ' built or started from them.' + (files !== '' ? `\n${files}` : ''),
    },
    {
      marker: 'viable-slot:not-found:',
      phrase: () => 'This project has no workload for that yet — its preview is created when the project'
        + ' is confirmed. Read project_status.',
    },
    {
      marker: 'legacy-target:',
      phrase: () => 'This project was generated with an earlier application layout the platform no'
        + ' longer writes into. It keeps running, but no story or change can be applied to it.'
        + ' reinitialize_project rebuilds it with the current layout and keeps its stories.',
    },
    {
      marker: 'viable-project:missconfigured:',
      phrase: () => 'This project\'s analysis is missing from its sandbox, so there is nothing to'
        + ' build a story from. reinitialize_project restores it.',
    },

    // ── A consent or a confirmation only a person can give ───────────────────────────────────────
    // Above the planning markers on purpose: a story start refused for the consent reaches a
    // connector as `planning:commit-failed:<transition>:<the refusal>`, and it is the consent that
    // the person has to act on. The thrown `ConnectConsentRequired` is phrased by `registerCatalogue`
    // itself; this entry answers the same refusal stored as text on a run.
    {
      marker: 'viable-connect:consent-required:',
      phrase: detail => {
        const { url, deadline } = consentDetail(detail)

        return consentRequiredPhrase(url, deadline)
      },
    },
    {
      // The web refusal (`@owlmeans/payment` `PerformanceConsentRequired`) reaching a connector
      // through a stored run error or a planning commit: no URL travels with it.
      marker: 'performance-consent-required',
      phrase: () => consentRequiredPhrase(''),
    },
    {
      // A conversion's confirmation, where the class did not survive: the fields are in the detail.
      // The thrown class is phrased by the conversion tools themselves, with the call to repeat.
      marker: 'viable-connect:confirmation-required:',
      phrase: detail => confirmationRequiredPhrase(ConnectConfirmationRequired.decode(detail)),
    },

    // ── A story refused by the platform's planning ───────────────────────────────────────────────
    // Stories are planning cards, and every change to one is a transition the platform validates:
    // the flow decides which move is open from a status, the head decides whether the story changed
    // under the caller, and a transition is durable before it has committed.
    {
      marker: 'viable-project:story:not-found:',
      phrase: ref => `This project has no story${ref !== '' ? ` ${ref}` : ''}. list_stories shows the`
        + ' codes it has; a story of another project is named together with that projectId.',
    },
    {
      // Before the generic refusal below: a story named an area the project's map does not know.
      marker: 'viable-project:story:missconfigured:unknown-area:',
      phrase: key => `This project has no area${key !== '' ? ` "${key}"` : ''}. project_apps lists the area keys a`
        + ' story may name (guest, user, admin, operator and the project\'s own areas); leave area out to let the'
        + ' platform decide it.',
    },
    {
      // Before the generic refusal below: a retype the card's state or the client refuses.
      marker: 'viable-project:story:missconfigured:retype:',
      phrase: why => RETYPE_REFUSALS[why.split(/[\s:]/)[0] ?? ''] ?? `The card cannot change its type now${aside(why)}; card_status says where it stands.`,
    },
    {
      // A person may write a card's design prose, its requirements' texts and a proposal's decision — nothing else.
      marker: 'viable-project:story:missconfigured:artifact-locked:',
      phrase: where => `That part of the card is the platform's to write${aside(where)}: a proposal is decided`
        + ' (accept or dismiss) and nothing else of it changes; a plan and a task\'s operations are never written by hand.',
    },
    {
      // Before the generic refusals below: a record of the project, not a card of it.
      marker: 'viable-project:story:missconfigured:record-in-use:',
      phrase: key => `The record${key !== '' ? ` "${key}"` : ''} stays: a card that is not finished uses it. get_record names its cards.`,
    },
    {
      marker: 'viable-project:story:missconfigured:record-key:',
      phrase: key => `A record is known by one key${key !== '' ? ` ("${key}")` : ''}: lower-case words joined by dashes, one of its kind, and`
        + ' it never changes. list_records shows the keys in use.',
    },
    {
      marker: 'planning:fields-invalid:body:',
      phrase: detail => `The record does not have the shape its kind asks for${aside(detail)}. save_record says what each kind`
        + ' holds; get_record shows one that does.',
    },
    {
      // A batch of files that takes no change now: a card running or completed, a request's batch already sent.
      marker: 'materials-batch:locked:',
      phrase: why => BATCH_LOCKED_REFUSALS[why.split(/[\s:|]/)[0] ?? '']
        ?? `The card's files cannot change now${aside(why)}: only a planned or failed card takes files or gives them`
        + ' back. Nothing was attached or removed; card_status says where it stands.',
    },
    {
      marker: 'planning:card-type-not-allowed:',
      phrase: detail => `That card cannot sit there${aside(detail)}: a spec holds features, user stories, improvements`
        + ' and tasks; a feature holds user stories, improvements and tasks; nothing else holds cards.',
    },
    {
      marker: 'viable-project:story:missconfigured:',
      phrase: reason => `The story is not in a state that change applies to${aside(reason)}. A completed`
        + ' story has generated code behind it and is neither reworded nor deleted; story_status says'
        + ' where it stands.',
    },
    {
      marker: 'planning:illegal-transition:',
      phrase: move => `That move is not open from the status the story is in${aside(move)}. A story in`
        + ' progress is already being developed — read story_status; only a story in progress can be'
        + ' completed, and a completed one is put back with reset_story before it is developed again.'
        + ' story_status says where it stands.',
    },
    {
      marker: 'planning:workcard-conflict:',
      phrase: () => 'The story changed between reading it and this change, so nothing was written. Read'
        + ' it again with story_status and repeat the change if it still applies.',
    },
    {
      marker: 'planning:workcard-not-found:',
      phrase: () => 'The platform has no such story or project for this account. list_projects and'
        + ' list_stories show what exists.',
    },
    {
      marker: 'planning:fields-invalid:',
      phrase: detail => `The platform refused the story as malformed${aside(detail)}. Say it again as one`
        + ' plain narrative sentence.',
    },
    {
      marker: 'planning:commit-timeout:',
      phrase: () => 'The platform accepted the change and has not applied it yet. It is neither lost nor'
        + ' undone: read story_status or list_stories in a moment rather than repeating the call.',
    },
    {
      marker: 'planning:commit-failed:',
      phrase: cause => `The platform accepted the change and then could not apply it${aside(cause)}.`
        + ' Read story_status for where the story stands before retrying.',
    },

    // ── A balance, rather than a fault ───────────────────────────────────────────────────────────
    {
      marker: 'out-of-tokens:conversion-budget',
      phrase: () => 'The account balance will not cover this conversion stage. conversion_status'
        + ' carries the estimate; the balance is topped up in the web application.',
    },
    {
      marker: 'out-of-tokens:project-budget',
      phrase: () => 'The account balance is below the floor a new project needs. It is topped up in'
        + ' the web application.',
    },
    {
      marker: 'out-of-tokens:story-budget',
      phrase: () => 'The account balance will not cover developing a story. It is topped up in the'
        + ' web application.',
    },

    // ── A plan, rather than a fault ──────────────────────────────────────────────────────────────
    // Thrown, both are phrased by `personRefusalPhrase` and notified; these answer the same refusal
    // stored as text or wrapped in another one.
    {
      marker: 'capability-required:',
      phrase: params => capabilityRequiredPhrase(params),
    },
    {
      marker: 'limit-exhausted:',
      phrase: packed => limitExhaustedPhrase(packed),
    },

    // ── GitHub, production domains and the app's own sign-in ─────────────────────────────────────
    {
      marker: 'github:not-connected',
      phrase: () => 'This project has no GitHub connection, or its access was revoked. connect_github gives'
        + ' the user an address to authorize it in their browser; once they finished there, call this tool again.',
    },
    {
      marker: 'github:not-published',
      phrase: () => 'This project is not linked to a GitHub repository yet, so there is nothing to push'
        + ' to or pull from. Publish it to a repository first (publish_to_github).',
    },
    {
      marker: 'oauth:invalid-or-expired-state',
      phrase: () => 'The GitHub authorization expired or was already used. Call connect_github again'
        + ' and let the user finish it in the browser.',
    },
    {
      marker: 'viable-domain:taken:',
      phrase: domain => `That domain${domain !== '' ? ` (${domain})` : ''} is already attached to another`
        + ' project\'s production site. Detach it there first, or use another domain.',
    },
    {
      // Above `iam-refused:`, which would answer it too: the staff group refuses only some changes.
      marker: 'iam:group:managed:',
      phrase: key => `The group${aside(key)} is the platform's own staff group: its members, bundles and existence`
        + ' are kept by the platform and cannot be changed here. Its permissions can — grant or restrict them'
        + ' with manage_app_grant (group). Nothing was changed.',
    },
    {
      marker: 'iam-refused:',
      phrase: code => `The application's sign-in refused this change on its own terms${aside(code)} — a`
        + ' managed group or permission, the last owner, or an organization with nobody in it. Nothing'
        + ' was changed.',
    },

    // ── The person's own records ─────────────────────────────────────────────────────────────────
    {
      marker: 'viable-intent:expired:',
      phrase: () => 'That code answers no prompt: a prompt typed on the public site waits only two minutes,'
        + ' and is gone once it was picked up. Nothing was collected — ask the user what they want built,'
        + ' or to type it on the site again.',
    },
    {
      marker: 'viable-intent:throttled:',
      phrase: retry => `Too many prompt pickups from this address just now${retry !== '' ? ` — try again in ${retry} s` : ''}.`
        + ' Nothing was collected.',
    },
    {
      marker: 'marketing-consent:unknown:',
      phrase: () => 'One of those consents is not one this account has, so nothing was withdrawn —'
        + ' privacy_choices lists them by key.',
    },
    {
      marker: 'authorization:forbidden:token',
      phrase: () => 'None of the user\'s own access tokens has that id, so nothing was revoked —'
        + ' list_access_tokens shows them.',
    },

    // ── A project's applications ─────────────────────────────────────────────────────────────────
    {
      marker: 'slot-app:unknown:',
      phrase: app => `The preview serves no application${aside(app)}. project_apps lists the project's`
        + ' applications by name. Nothing was restarted.',
    },
    {
      marker: 'slot-app:restart-unsupported',
      phrase: () => 'This project\'s preview runs a runtime older than restarting one application on its own,'
        + ' so nothing was restarted. Restart the whole preview with preview_control { action: restart } —'
        + ' that also brings the current runtime.',
    },
    {
      // The platform's `AppsChangeRefused`: the sentence is the platform's own reading of the map.
      marker: 'slot-app:change-refused:',
      phrase: sentence => `${sentence !== '' ? `${sentence} ` : 'The platform refused that change of the project\'s applications. '}`
        + 'Nothing was changed — project_apps lists the applications and areas as they stand.',
    },
    {
      marker: 'slot-app:apps-unsupported',
      phrase: () => 'This project\'s preview runs a runtime that addresses only its main application. Restart'
        + ' the whole preview with preview_control { action: restart } — that brings the current runtime.',
    },

    // ── A project's structure step ───────────────────────────────────────────────────────────────
    // The platform's preliminary refusals, by marker: their classes are the platform's own. The rule
    // breach first — its marker sits inside the family's.
    {
      marker: 'preliminary:structure-invalid:',
      phrase: issues => `The structure breaks the platform's rules${aside(issues)}, so nothing was changed.`
        + ' project_structure lists the issues and the part kinds this platform takes; fix them and submit again.',
    },
    {
      marker: 'preliminary:case-choice:',
      // The codes and the phrase speak the same words (a blueprint, its case).
      phrase: codes => `The blueprint or case cannot stand as chosen${aside(choiceIssuesOf(codes))}, so nothing was created or changed.`
        + ' describe_blueprints lists the blueprints (the cases of its stack entry) with their cases (the categories) and bot'
        + ' platforms; choose again, or leave the blueprint out to let the platform decide.',
    },
    {
      marker: 'preliminary:not-found:',
      phrase: () => 'This project has no structure step: the platform decided its structure while drafting it.'
        + ' Read project_status; once the specification is in, project_structure shows the project\'s structure.',
    },
    {
      marker: 'preliminary:stale:',
      phrase: revision => `The structure changed since it was read${revision !== '' ? ` (it is at revision ${revision} now)` : ''},`
        + ' so nothing was changed. Read project_structure again and make the change over its new revision.',
    },
    {
      marker: 'preliminary:closed:',
      phrase: status => `The structure step takes no change now${status !== '' ? ` — it is ${status}` : ''}.`
        + ' project_structure says where it stands.',
    },
    {
      // The structure step of a new project waits for the person's decision: their choice and agreement.
      marker: 'preliminary:agreement-required:',
      phrase: why => STRUCTURE_AGREEMENT_REQUIRED[why.split(/[\s:]/)[0] ?? ''] ?? STRUCTURE_AGREEMENT_REQUIRED.decision!,
    },
    {
      // The first confirm of a project whose brief is not finished: `<phase>:<status>`.
      marker: 'preliminary:incomplete:',
      phrase: at => 'The project is not drafted yet' + (at.includes(':failed') ? ', since its drafting failed' : at.includes(':awaiting')
        ? ': its structure waits for the person\'s decision, which project_structure shows' : '') + ', so there is nothing to confirm and nothing was'
        + ' changed. Read project_status, and confirm once the draft is complete.',
    },
    {
      marker: 'preliminary:ledger-open:',
      phrase: ids => `The plan places some of the stated requirements nowhere${aside(ids)}, so nothing was confirmed. Ask the person whether they`
        + ' still want them: say so in the specification, or take their markers out of it, and confirm again.',
    },
    {
      marker: 'preliminary:unsupported:',
      phrase: what => STRUCTURE_UNSUPPORTED_SUBMISSION[what.split(/[\s:]/)[0] ?? ''] ?? `The structure step does not take that submission from a connector${aside(what)}; project_structure shows what it holds.`,
    },

    // ── A card the project's own state holds up ─────────────────────────────────────────────────
    // A failed card's warning (or its run's error): what stops it lies outside the card, so every retry fails the same way.
    {
      marker: PROJECT_REPAIR_BROKEN_LEAD,
      phrase: faults => `The project itself does not build, with or without this card${aside(faults)}, so running the card`
        + ' again fails the same way. repair_card mends the project, then starts the card again; it spends credits.',
    },
    {
      marker: DESIGN_REPAIR_BLOCKED_LEAD,
      phrase: reasons => 'The card\'s design is blocked: the project\'s code contradicts itself outside this card'
        + `${aside(reasons)}, so designing or running it again fails the same way. repair_card fixes`
        + ' that code, then starts the card again; it spends credits.',
    },
    {
      marker: DESIGN_REPAIR_UNRESOLVED_LEAD,
      phrase: reasons => 'The card\'s design still contradicts the project\'s code'
        + `${aside(reasons)}, so designing or running it again fails the same way. repair_card fixes the project's`
        + ' code, then starts the card again; it spends credits.',
    },

    // ── The project is busy ──────────────────────────────────────────────────────────────────────
    {
      // Before the generic refusal below: a re-run of a spec or a feature while it runs, or one of its cards does.
      marker: 'viable-project:agent:occupied:rerun:running',
      phrase: () => 'That card is running now, so nothing of it starts again. card_status follows the run; once it'
        + ' ends, rerun_card builds the cards it left failed or unfinished.',
    },
    {
      marker: 'viable-project:agent:occupied:rerun:member',
      phrase: () => 'One of the cards inside it is running on its own, so the card does not start beside it.'
        + ' card_status follows that run; ask again once it ends.',
    },
    {
      marker: 'viable-project:agent:occupied:',
      phrase: verb => `The platform is already working on this project${aside(verb)}.`
        + ' Read project_status and ask again once it settles.',
    },
    {
      // Spelled with its package prefix, unlike every marker above: `locked:` alone is a substring of
      // ordinary English and of `unlocked:`, and a false match would answer some other refusal with
      // this sentence.
      marker: 'viable-agent-common:locked:',
      phrase: task => `The platform holds this project's lock${aside(task)}.`
        + ' Read project_status and ask again once it settles.',
    },
    // ── The agent's controls and the story batch ─────────────────────────────────────────────────
    {
      marker: `${AGENT_NOT_RUNNING_MARKER}:`,
      phrase: what => `Nothing is running on this project right now that this reaches${aside(what)}, so there is`
        + ' nothing to stop or to send a message to. project_status shows what the agent is doing; steer_agent'
        + ' reaches only an open-ended change while it works — modify_project starts one.',
    },
    {
      marker: `${WORKCARD_BATCH_ACTIVE_MARKER}:`,
      phrase: batch => `A story batch is already running on this project${aside(batch)} — one runs at a time.`
        + ' story_batch_status shows it; cancel_story_batch stops it, once the user agreed, before another starts.',
    },
    {
      // Before the batch's own refusal below: a re-run that found nothing to build.
      marker: `${WORKCARD_BATCH_EMPTY_MARKER}:rerun:failed`,
      phrase: () => 'Nothing was started: none of the cards inside it failed. card_status lists them; rerun_card'
        + ' { scope: unfinished } builds every card inside it that is not completed.',
    },
    {
      marker: `${WORKCARD_BATCH_EMPTY_MARKER}:rerun:unfinished`,
      phrase: () => 'Nothing was started: every card inside it is completed, so nothing is left to run.',
    },
    {
      // Before the batch's own refusal below: a repair asked for a card the project does not hold up.
      marker: `${WORKCARD_BATCH_EMPTY_MARKER}:repair:not-blocked`,
      phrase: () => 'Nothing was started: nothing in the project itself holds that card up,'
        + ' so repair_card has nothing to fix. card_status shows where it stands; run_card runs a failed'
        + ' card again (the web application\'s Retry).',
    },
    {
      marker: WORKCARD_BATCH_EMPTY_MARKER,
      phrase: () => 'Nothing was started: the selection holds no planned or designed story of this project, and a'
        + ' batch implements planned and designed stories only. list_stories shows where each stands; reset_story'
        + ' puts a failed or completed one back to planned.',
    },
    {
      marker: 'git-busy:',
      phrase: () => 'A git operation is already running on this project. Retry once it settles.',
    },

    // ── The connector, from the platform's side of it ────────────────────────────────────────────
    {
      marker: 'viable-connect:local-unsupported:',
      phrase: op => `That addresses infrastructure a local project does not have${aside(op)}:`
        + ' sandbox lifecycle, production, preview watching and remote git are cloud-target only.',
    },
    {
      marker: 'viable-connect:session-gone:',
      phrase: () => 'No connector is attached to this project any more, and this needs one. Call the'
        + ' tool again — a session is opened on demand — then resume_pipeline for the run that'
        + ' stopped.',
    },
    {
      marker: 'viable-connect:session-not-found:',
      phrase: () => 'That session has expired or belongs to another profile. Call the tool again; a'
        + ' session is opened on demand.',
    },
    {
      marker: 'viable-connect:op-timeout:',
      phrase: () => 'The connector did not answer within the operation\'s own deadline. Retry it.',
    },
    {
      marker: 'viable-connect:op-refused:',
      phrase: detail => `The connector ran the operation and refused it${aside(detail)}.`,
    },
    {
      // A delegated write answered early whose outcome the platform never recorded.
      marker: 'viable-connect:call-lost:',
      phrase: () => 'The platform lost the outcome of this call: the process running it stopped before'
        + ' it recorded an answer, so it may or may not have taken effect. Do not repeat it blindly —'
        + ' first read the matching status tool (project_status for a project, story_status for a story,'
        + ' conversion_status for a conversion), then repeat the call only if nothing changed.',
    },
    {
      marker: 'viable-connect:op-unknown:',
      phrase: () => 'That operation is unknown, already answered, or belongs to another session.',
    },

    // ── A value the platform will not store ──────────────────────────────────────────────────────
    // `AuthenPayloadError(<field>)` — the web branding save's refusal, and the connector save's,
    // which reuses its validation. The detail is the wire field, so a project setting is answered with
    // its own rule; any other field still reads as a sentence.
    {
      marker: 'authen:payload:',
      phrase: field => {
        const setting = settingsHelper.projectSettingOf(field)

        return setting != null
          ? `The platform refused the ${setting.label} setting: it takes ${setting.rule}. Nothing was`
            + ' changed — project_settings shows what is stored.'
          : `The platform refused a value in this call as malformed${aside(field)}. Nothing was changed;`
            + ' correct that value and call the tool again.'
      },
    },

    // ── The call itself ──────────────────────────────────────────────────────────────────────────
    {
      marker: 'viable-api:agent:',
      phrase: verb => `The platform's agent could not complete this${aside(verb)}.`
        + ' project_status and conversion_status say where things stand; the call is retryable.',
    },
    {
      marker: 'api:client:auth:',
      phrase: () => 'The platform refused this access token. It is issued in the web application and'
        + ' can be revoked there — check VIABLE_API_TOKEN.',
    },
    {
      marker: 'api:client:crashed:',
      phrase: () => 'The platform errored on this call. Retry it, and read project_status for where'
        + ' the project actually stands before assuming nothing happened.',
    },
    {
      marker: 'api:client:forbidden',
      phrase: () => 'This token may not do that: the project belongs to another account, or the'
        + ' capability is not on this plan.',
    },
    // A production body carries only an incident id, so a refusal whose class never reaches this
    // process is known by its STATUS alone (`@owlmeans/api` `ApiStatusError`).
    {
      marker: 'api:client:status:428',
      phrase: () => consentRequiredPhrase(''),
    },
    {
      marker: 'api:client:status:402',
      phrase: () => 'Nothing was started: the account balance will not cover this. Ask the user to top up'
        + ' in Billing in the OwlMeans web application, then call this tool again.',
    },
  ]

  /** Everything up to the first stack frame — a parent agent can act on none of what follows. */
  const withoutStack = (text: string): string => {
    const lines = text.split('\n')
    const frame = lines.findIndex(line => STACK_FRAME.test(line))

    return (frame < 0 ? lines : lines.slice(0, frame)).join('\n').trim()
  }

  /**
   * Whether this error is what `ResilientError.ensure` leaves when NOTHING recognised the class.
   *
   * Its fall-through converter is `new resilientErrorClass(err.message, err.stack)` against a
   * constructor whose signature is `(type, message, stack)` — so `type` holds the original MESSAGE
   * and `message` holds the original STACK, with no marshalling separator anywhere to give the shape
   * away. Nothing about that path is exotic: `processResponse` in `@owlmeans/api` ensures ANY string
   * response body, and an edge 502/503 answers in plain text (`upstream connect error …`), so a
   * gateway failure was handed to the parent agent as a trace of the SDK's own frames.
   *
   * It is recognised by the head every runtime prints for a stack — `<Name>: <message>` followed by
   * the frames — and what survives is the message the runtime put there, which for the plain-text
   * body IS the refusal. The check is deliberately positional rather than a regex over `<Name>`: the
   * type can itself be a whole marshalled string carrying newlines, and only the segment BEFORE the
   * match has to be a single-line error name.
   */
  const baseConverted = (e: ResilientError): boolean => {
    if (e.type === '') return false
    const at = e.message.indexOf(`: ${e.type}`)
    if (at < 0) return false
    const rest = e.message.slice(at + e.type.length + 2)

    return !e.message.slice(0, at).includes('\n') && (rest === '' || rest.startsWith('\n'))
  }

  /**
   * Where the marker actually is, for anything that can carry one.
   *
   * `ResilientError.ensure` rebuilds a class this process never registered by putting the whole
   * marshalled string in `type` and its own local STACK in `message` — and every refusal the
   * platform raises is such a class, since they are declared in packages the SDK does not depend on.
   * So the marker can be in either field, and a stored run error carries it as a bare string.
   *
   * {@link baseConverted} is asked FIRST, because that rebuild is the one shape where the stack sits
   * outside the marshalling and the fields are swapped: everything below reads `message` as text and
   * would hand the trace straight to the reader.
   */
  const textOf = (e: unknown): string => {
    if (typeof e === 'string') return e
    if (!(e instanceof Error)) return String(e ?? '')
    if (e instanceof ResilientError && baseConverted(e)) return e.type
    const type = e instanceof ResilientError ? e.type : ''
    if (e.message.includes(ResilientError.separator)) return e.message
    if (type.includes(ResilientError.separator)) return type

    return e.message !== '' ? e.message : type
  }

  const refusalMessage = (e: unknown): string => {
    const parts = textOf(e).split(ResilientError.separator)

    return parts.length > 1 ? withoutStack(parts[1] ?? '') : (parts[0] ?? '')
  }

  const refusalPhrase = (e: unknown): string => {
    const message = refusalMessage(e)
    if (message === '') return UNKNOWN_REFUSAL

    const known = refusals.find(entry => message.includes(entry.marker))
    if (known == null) {
      return MARKER_SHAPE.test(message) ? `${message}\n${UNPHRASED_REFUSAL}` : message
    }

    const detail = message.slice(message.indexOf(known.marker) + known.marker.length)
      .replace(/^:/, '').trim()

    return known.phrase(detail)
  }

  return {
    consentRequiredPhrase, confirmationRequiredPhrase, unconfirmedConversionPhrase, unconfirmedAdvicePhrase, capabilityRequiredPhrase,
    limitExhaustedPhrase, personRefusalPhrase, refusalMessage, refusalPhrase, refusals,
  }
}

export const refusalHelper = createRefusalHelper()

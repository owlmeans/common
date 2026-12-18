import { workcardDesignHelper } from '../design/workcard.js'
import {
  REQUESTED_USER_STORY_CAP, REQUIREMENT_MATERIAL_PREFIX, REQUIREMENT_PARTS, REQUIREMENT_PROMPT_PREFIX,
  REQUIREMENT_USER_STORY_PREFIX,
  REQUIREMENTS_SECTION_CAPABILITIES, REQUIREMENTS_SECTION_EXPERIENCE, REQUIREMENTS_SECTION_PLATFORM,
  REQUIREMENTS_SECTION_RULES, REQUIREMENTS_SECTION_TECHNICAL, RequirementKind, RequirementPart, UserStoryKind,
} from './consts.js'
import {
  REQUIREMENT_PART_TITLES, REQUIREMENT_RECONCILE_MIN_SHARE, REQUIREMENTS_CARD_EMPHASIS_NOTE, REQUIREMENTS_CARD_EMPHASIS_TAG, REQUIREMENTS_CARD_INTRO,
  REQUIREMENTS_CARD_NOTE_TITLE, REQUIREMENTS_CARD_TITLE, REQUIREMENTS_FILE_INTRO, REQUIREMENTS_FILE_TITLE,
} from './requirements/consts.js'
import type { RequirementsCardOptions, RequirementsFileUserStory, RequirementsHelper } from './requirements/types.js'
import type {
  MergedUserStoryDraft, RequirementPackage, RequirementsDocument, StatedRequirement,
} from './types.js'

export const createRequirementsHelper = (): RequirementsHelper => {
  /** Code-unit order — never a locale compare, whose answer depends on the machine. */
  const byText = (a: string, b: string): number => a < b ? -1 : a > b ? 1 : 0

  /** One line of markdown out of any text: a newline inside a list item would end it. */
  const oneLine = (text: string | undefined): string => (text ?? '').replace(/\s+/g, ' ').trim()

  /** Case and whitespace collapsed, so "the same story twice" is recognised as such. */
  const canonical = (userStory: string): string => userStory.trim().replace(/\s+/g, ' ').toLowerCase()

  /** A letter or a digit of any script — what a word is made of. */
  const wordChar = /[\p{L}\p{N}]/u

  /** Leading and trailing punctuation dropped: "leave requests." quotes the same words as "leave requests". */
  const trimmed = (text: string): string => text.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '')

  /** Whether `shorter` occurs in `longer` as whole words — never starting or ending inside a word. */
  const nested = (shorter: string, longer: string): boolean => {
    if (shorter === '') return false
    for (let at = longer.indexOf(shorter); at >= 0; at = longer.indexOf(shorter, at + 1)) {
      const before = at > 0 ? longer[at - 1]! : ''
      const after = longer[at + shorter.length] ?? ''
      if (!wordChar.test(before) && !wordChar.test(after)) return true
    }

    return false
  }

  const prefixRank = (prefix: string): number =>
    prefix === REQUIREMENT_PROMPT_PREFIX ? 0
      : prefix === REQUIREMENT_USER_STORY_PREFIX ? 1
        : prefix === REQUIREMENT_MATERIAL_PREFIX ? 2 : 3

  const compareIds = (a: string, b: string): number => {
    const left = /^([A-Za-z]*)(\d*)$/.exec(a)
    const right = /^([A-Za-z]*)(\d*)$/.exec(b)
    if (left == null || right == null) {
      return byText(a, b)
    }

    return prefixRank(left[1]!) - prefixRank(right[1]!)
      || byText(left[1]!, right[1]!)
      || (left[2] === '' || right[2] === '' ? 0 : Number(left[2]) - Number(right[2]))
      || byText(a, b)
  }

  const sorted = (items: readonly StatedRequirement[]): StatedRequirement[] =>
    [...items].sort((a, b) => compareIds(a.id, b.id))

  const textOf = (item: StatedRequirement, part: RequirementPart): string => oneLine(item.parts?.[part])

  const uniqueParts = (parts: readonly RequirementPart[]): RequirementPart[] => [...new Set(parts)]

  const packagesOf = (packages: RequirementPackage[] | undefined): string =>
    (packages ?? []).map(entry => `${oneLine(entry.name)} (${entry.side})`).join(', ')

  /** Every `@owlmeans/<name>` read as `<name>`, so no prompt plugin mistakes a card for a package mention. */
  const unscoped = (text: string): string => text.replace(/@owlmeans\//g, '')

  const partsOf = (items: readonly StatedRequirement[], parts: readonly RequirementPart[]): StatedRequirement[] =>
    sorted(items.filter(item => parts.some(part => textOf(item, part) !== '')))

  /** Every requirement with every part, the emphasised parts tagged — a part is emphasis, never a filter. */
  const emphasisCard = (items: readonly StatedRequirement[], options: RequirementsCardOptions): string => {
    if (items.length === 0) {
      return ''
    }
    const emphasis = new Set(options.emphasis ?? [])
    const lines = [`# ${REQUIREMENTS_CARD_TITLE}`, REQUIREMENTS_CARD_INTRO, ...(emphasis.size > 0 ? [REQUIREMENTS_CARD_EMPHASIS_NOTE] : []), '']
    for (const item of sorted(items)) {
      lines.push(`- ${item.id} (${item.kind}): ${oneLine(item.statement)} (requested as: "${oneLine(item.quote)}")`)
      for (const part of REQUIREMENT_PARTS) {
        if (textOf(item, part) === '') {
          continue
        }
        const packages = part === RequirementPart.Tech ? packagesOf(item.packages) : ''
        lines.push(
          `  - ${REQUIREMENT_PART_TITLES[part]}${emphasis.has(part) ? ` ${REQUIREMENTS_CARD_EMPHASIS_TAG}` : ''}: ${textOf(item, part)}`
          + (packages !== '' ? ` — npm packages: ${packages}` : ''),
        )
      }
      if (oneLine(item.note) !== '') {
        lines.push(`  - ${REQUIREMENTS_CARD_NOTE_TITLE}: ${oneLine(item.note)}`)
      }
    }

    return unscoped(lines.join('\n'))
  }

  const card: RequirementsHelper['card'] = (items, parts) => {
    if (!Array.isArray(parts)) {
      return emphasisCard(items, parts as RequirementsCardOptions)
    }
    const wanted = uniqueParts(parts as readonly RequirementPart[])
    const selected = partsOf(items, wanted)
    if (selected.length === 0) {
      return ''
    }

    const lines = [`# ${REQUIREMENTS_CARD_TITLE}`, REQUIREMENTS_CARD_INTRO]
    for (const part of wanted) {
      const rows = selected.filter(item => textOf(item, part) !== '')
      if (rows.length === 0) {
        continue
      }
      lines.push('', `## ${REQUIREMENT_PART_TITLES[part]}`)
      for (const item of rows) {
        const packages = part === RequirementPart.Tech ? packagesOf(item.packages) : ''
        lines.push(
          `- ${item.id}: ${textOf(item, part)} (requested as: "${oneLine(item.quote)}")`
          + (packages !== '' ? ` — npm packages: ${packages}` : ''),
        )
      }
    }

    return unscoped(lines.join('\n'))
  }

  const specificationLine = (item: StatedRequirement, text: string): string =>
    `- **${item.id}** — ${text} (“${oneLine(item.quote)}”)`

  const specificationSections = (items: readonly StatedRequirement[]): string => {
    const ordered = sorted(items)
    const sections: Array<[string, string[]]> = [
      [REQUIREMENTS_SECTION_CAPABILITIES, ordered
        .filter(item => item.kind === RequirementKind.UserStory)
        .map(item => specificationLine(item, oneLine(item.statement)))],
      [REQUIREMENTS_SECTION_RULES, ordered
        .filter(item => textOf(item, RequirementPart.Ba) !== '')
        .map(item => specificationLine(item, textOf(item, RequirementPart.Ba)))],
      [REQUIREMENTS_SECTION_TECHNICAL, ordered
        .filter(item => textOf(item, RequirementPart.Tech) !== '')
        .map(item => {
          const packages = packagesOf(item.packages)

          return specificationLine(
            item, textOf(item, RequirementPart.Tech) + (packages !== '' ? ` — npm packages: ${packages}` : ''),
          )
        })],
      [REQUIREMENTS_SECTION_EXPERIENCE, ordered.flatMap(item => [
        ...(textOf(item, RequirementPart.Ux) !== ''
          ? [specificationLine(item, `UX: ${textOf(item, RequirementPart.Ux)}`)] : []),
        ...(textOf(item, RequirementPart.Ui) !== ''
          ? [specificationLine(item, `UI: ${textOf(item, RequirementPart.Ui)}`)] : []),
      ])],
      [REQUIREMENTS_SECTION_PLATFORM, ordered
        .filter(item => item.kind === RequirementKind.Platform || item.kind === RequirementKind.Unsupported)
        .map(item => {
          const note = oneLine(item.note)

          return specificationLine(item, oneLine(item.statement) + (note !== '' ? ` — ${note}` : ''))
        })],
    ]
    const rendered = sections
      .filter(([, lines]) => lines.length > 0)
      .map(([title, lines]) => [`## ${title}`, '', ...lines].join('\n'))

    return rendered.length > 0 ? `\n\n${rendered.join('\n\n')}` : ''
  }

  const idsInSpecification = (spec: string): Set<string> =>
    new Set([...spec.matchAll(/\*\*([RSM]\d+)\*\*/g)].map(match => match[1]!))

  const retained = (items: readonly StatedRequirement[], spec: string): StatedRequirement[] => {
    const marked = idsInSpecification(spec)

    return sorted(items.filter(item => marked.has(item.id)))
  }

  const sliceFor = (doc: RequirementsDocument, code: string): StatedRequirement[] =>
    sorted(doc.items
      .filter(item => item.stories?.includes(code) === true)
      .map(({ stories: _userStories, ...item }) => item))

  const frontmatterOf = (items: readonly StatedRequirement[]): Partial<Record<RequirementPart, string[]>> => {
    const ordered = sorted(items)
    const ids: Partial<Record<RequirementPart, string[]>> = {}
    for (const part of REQUIREMENT_PARTS) {
      const of = ordered.filter(item => textOf(item, part) !== '').map(item => item.id)
      if (of.length > 0) {
        ids[part] = of
      }
    }

    return ids
  }

  const fileEntry = (item: StatedRequirement): string[] => {
    const lines = [
      `### ${item.id}. ${oneLine(item.statement)}`,
      '',
      `- Kind: ${item.kind}`,
      `- Requested as: “${oneLine(item.quote)}”`,
    ]
    for (const part of REQUIREMENT_PARTS) {
      if (textOf(item, part) !== '') {
        lines.push(`- ${REQUIREMENT_PART_TITLES[part]}: ${textOf(item, part)}`)
      }
    }
    const packages = packagesOf(item.packages)
    if (packages !== '') {
      lines.push(`- Packages: ${packages}`)
    }
    if (oneLine(item.note) !== '') {
      lines.push(`- Note: ${oneLine(item.note)}`)
    }
    if ((item.stories ?? []).length > 0) {
      lines.push(`- Stories: ${[...item.stories!].sort(byText).join(', ')}`)
    }

    return lines
  }

  const requirementsFile = (project: RequirementsDocument, userStories: readonly RequirementsFileUserStory[]): string => {
    const blocks: string[] = [`# ${REQUIREMENTS_FILE_TITLE}\n\n${REQUIREMENTS_FILE_INTRO}`]

    if (project.items.length > 0) {
      const lines = ['## Project']
      for (const item of sorted(project.items)) {
        lines.push('', ...fileEntry(item))
      }
      const uncovered = [...(project.uncovered ?? [])].sort(compareIds)
      if (uncovered.length > 0) {
        lines.push('', `Not covered by any story yet: ${uncovered.join(', ')}.`)
      }
      blocks.push(lines.join('\n'))
    }

    for (const userStory of userStories) {
      if (userStory.items.length === 0) {
        continue
      }
      const lines = [`## Story ${userStory.code}. ${oneLine(userStory.title)}`]
      for (const item of sorted(userStory.items)) {
        lines.push('', ...fileEntry(item))
      }
      blocks.push(lines.join('\n'))
    }

    if (blocks.length === 1) {
      blocks.push('No requirements were stated.')
    }

    return `${blocks.join('\n\n')}\n`
  }

  /** JSON with every object's keys sorted and `undefined` members left out — one text per value. */
  const canonicalJson = (value: unknown): string => {
    if (Array.isArray(value)) {
      return `[${value.map(canonicalJson).join(',')}]`
    }
    if (value != null && typeof value === 'object') {
      const record = value as Record<string, unknown>

      return `{${Object.keys(record).filter(key => record[key] !== undefined).sort(byText)
        .map(key => `${JSON.stringify(key)}:${canonicalJson(record[key])}`).join(',')}}`
    }

    return JSON.stringify(value) ?? 'null'
  }

  const digest = (items: readonly StatedRequirement[]): string =>
    workcardDesignHelper.designHash(canonicalJson(sorted(items)))

  const mergeRequested: RequirementsHelper['mergeRequested'] = (merged, requested, options = {}) => {
    const result = [...merged]
    const flowCount = merged.filter(entry => entry.kind === UserStoryKind.Flow).length
    const seen = new Set(merged.map(entry => canonical(entry.story)))
    const cap = options.cap ?? REQUESTED_USER_STORY_CAP
    let kept = 0

    for (const draft of requested) {
      if (kept >= cap) {
        break
      }
      const text = canonical(draft.story ?? '')
      // A requested story that repeats one the list already has is one develop run spent twice.
      if (text === '' || seen.has(text)) {
        continue
      }
      seen.add(text)
      kept += 1

      const anchor = draft.after != null ? Number(draft.after) : Number.NaN
      const after = flowCount > 0 && Number.isFinite(anchor)
        ? Math.min(Math.max(Math.trunc(anchor), 1), flowCount)
        : undefined
      const entry: MergedUserStoryDraft = {
        story: draft.story.trim(), area: draft.area, kind: UserStoryKind.Requested, ...(after != null ? { after } : {}),
      }

      // The group of flow story N ends where flow story N + 1 starts — or at the end of the list.
      let at = result.length
      if (after != null) {
        let flow = 0
        for (let index = 0; index < result.length; index += 1) {
          if (result[index]!.kind === UserStoryKind.Flow) {
            flow += 1
            if (flow === after + 1) {
              at = index
              break
            }
          }
        }
      }
      result.splice(at, 0, entry)
    }

    return result
  }

  const mergeItems: RequirementsHelper['mergeItems'] = (kept, incoming) => {
    const result = [...kept]
    const same = (a: StatedRequirement, b: StatedRequirement): boolean =>
      a.source === b.source && canonical(a.quote) === canonical(b.quote)
    // A card's own ids (a story's `S`, its files' `M`) are renumbered past the highest of their prefix;
    // a prompt's `R` ids are the project's, one item each, and never renumbered.
    const numberOf = (prefix: string, id: string): number => {
      const match = new RegExp(`^${prefix}(\\d+)$`).exec(id)
      return match != null ? Number(match[1]) : 0
    }
    const next = new Map([REQUIREMENT_USER_STORY_PREFIX, REQUIREMENT_MATERIAL_PREFIX].map(prefix => [prefix, Math.max(
      0, ...result.map(item => numberOf(prefix, item.id)), ...incoming.map(item => numberOf(prefix, item.id)),
    )]))
    for (const item of incoming) {
      if (result.some(entry => same(entry, item))) continue
      const taken = result.some(entry => entry.id === item.id)
      const prefix = [...next.keys()].find(own => item.id.startsWith(own))
      if (taken && prefix == null) continue
      if (!taken) {
        result.push(item)
        continue
      }
      const number = next.get(prefix!)! + 1
      next.set(prefix!, number)
      result.push({ ...item, id: `${prefix}${number}` })
    }

    return sorted(result)
  }

  const reconcileIds: RequirementsHelper['reconcileIds'] = (previous, incoming, options = {}) => {
    const split = (id: string): [string, number] => {
      const match = /^([A-Za-z]*)(\d+)$/.exec(id)
      return match != null ? [match[1]!, Number(match[2])] : [id, 0]
    }
    const keysOf = (item: StatedRequirement): string[] => {
      const prefix = split(item.id)[0]
      return [item.quote, ...(item.alsoQuoted ?? [])]
        .map(quote => canonical(quote ?? '')).filter(quote => quote !== '').map(quote => `${prefix}\u0000${quote}`)
    }
    // Each previous quote (its own, then the ones merged into it) names its item; the first item wins a quote.
    const owner = new Map<string, string>()
    for (const item of previous) {
      for (const key of keysOf(item)) {
        if (!owner.has(key)) owner.set(key, item.id)
      }
    }
    const claimed = new Set<string>()
    const matched = incoming.map(item => {
      const id = keysOf(item).map(key => owner.get(key)).find(candidate => candidate != null && !claimed.has(candidate))
      if (id != null) claimed.add(id)
      return id
    })
    // The fallback, only for what no exact quote matched: one quote inside the other (a quote that grew or
    // shrank on an advice round), whole words only, same prefix, the shorter at least a minimum share of the
    // longer. Decided over every pair at once, the largest share first (then the earlier incoming item, then
    // the earlier previous one) — never first-come, so a fragment cannot take the id of the item it was cut from.
    const quotesOf = (item: StatedRequirement): string[] => [item.quote, ...(item.alsoQuoted ?? [])]
      .map(quote => trimmed(canonical(quote ?? ''))).filter(quote => quote !== '')
    const pairs: Array<{ index: number, order: number, id: string, share: number }> = []
    incoming.forEach((item, index) => {
      if (matched[index] != null) return
      const prefix = split(item.id)[0]
      previous.forEach((candidate, order) => {
        if (claimed.has(candidate.id) || split(candidate.id)[0] !== prefix) return
        let share = 0
        for (const mine of quotesOf(item)) {
          for (const theirs of quotesOf(candidate)) {
            const [shorter, longer] = mine.length <= theirs.length ? [mine, theirs] : [theirs, mine]
            if (nested(shorter, longer)) share = Math.max(share, shorter.length / longer.length)
          }
        }
        if (share >= REQUIREMENT_RECONCILE_MIN_SHARE) pairs.push({ index, order, id: candidate.id, share })
      })
    })
    pairs.sort((left, right) => right.share - left.share || left.index - right.index || left.order - right.order)
    for (const pair of pairs) {
      if (matched[pair.index] != null || claimed.has(pair.id)) continue
      claimed.add(pair.id)
      matched[pair.index] = pair.id
    }
    const next = new Map<string, number>()
    for (const id of [...previous.map(item => item.id), ...(options.reserved ?? [])]) {
      const [prefix, number] = split(id)
      next.set(prefix, Math.max(next.get(prefix) ?? 0, number))
    }
    const items = incoming.map((item, index) => {
      const kept = matched[index]
      if (kept != null) {
        return kept === item.id ? item : { ...item, id: kept }
      }
      const [prefix] = split(item.id)
      const number = (next.get(prefix) ?? 0) + 1
      next.set(prefix, number)

      return { ...item, id: `${prefix}${number}` }
    })
    const reserved = new Set(options.reserved ?? [])
    const withdrawn = [...new Set(previous.map(item => item.id))]
      .filter(id => !claimed.has(id) && !reserved.has(id)).sort(compareIds)

    return { items: sorted(items), withdrawn }
  }

  return {
    compareIds, partsOf, card, specificationSections, idsInSpecification, retained, sliceFor, frontmatterOf,
    requirementsFile, digest, mergeRequested, mergeItems, reconcileIds,
  }
}

export const requirementsHelper = createRequirementsHelper()

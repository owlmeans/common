import type { UploadPolicy } from '@owlmeans/upload'
import {
  MATERIALS_BATCH_EDITABLE_STATUSES, MATERIALS_BATCH_LIMITS, MATERIALS_BATCH_LINK_LIMITS, MATERIALS_BATCH_OWNER_MAX,
  MATERIALS_BATCH_POLICIES, MATERIALS_BATCH_PREFIX, MATERIALS_BATCH_PREFIXES, MATERIALS_CARDS_DIR,
  MATERIALS_RESEARCH_PURPOSE, MaterialsBatchKind,
} from './consts.js'
import type { MaterialsLimits, MaterialsLinkLimits } from './types.js'
import type { MaterialsBatchHelper } from './batch/types.js'
import { CARD_CODE_MAX, SAFE_SEGMENT } from './batch/consts.local.js'

export const createMaterialsBatchHelper = (): MaterialsBatchHelper => {
  const kinds: readonly string[] = Object.values(MaterialsBatchKind)

  const kindOf = (kind: MaterialsBatchKind): MaterialsBatchKind => {
    if (!kinds.includes(kind)) {
      throw new SyntaxError(`materials-batch: "${String(kind)}" is not a batch kind`)
    }

    return kind
  }

  const segmentOf = (value: string, max: number, what: string): string => {
    if (typeof value !== 'string' || value.length > max || !SAFE_SEGMENT.test(value)) {
      throw new SyntaxError(`materials-batch: "${String(value)}" is not ${what}`)
    }

    return value
  }

  const ownerOf = (ownerId: string): string => segmentOf(ownerId, MATERIALS_BATCH_OWNER_MAX, 'an owner id')

  const limitsOf = (kind: MaterialsBatchKind): Readonly<MaterialsLimits> => MATERIALS_BATCH_LIMITS[kindOf(kind)]

  const linkLimitsOf = (kind: MaterialsBatchKind): Readonly<MaterialsLinkLimits> => MATERIALS_BATCH_LINK_LIMITS[kindOf(kind)]

  const policyOf = (kind: MaterialsBatchKind): Readonly<UploadPolicy> => MATERIALS_BATCH_POLICIES[kindOf(kind)]

  const purposeOf = (kind: MaterialsBatchKind, ownerId: string): string => `${kindOf(kind)}-${ownerOf(ownerId)}`

  const researchPurposeOf = (kind: MaterialsBatchKind, ownerId: string): string =>
    `${purposeOf(kind, ownerId)}-${MATERIALS_RESEARCH_PURPOSE}`

  const prefixOf = (kind: MaterialsBatchKind, ownerId: string): string =>
    `${MATERIALS_BATCH_PREFIX[kindOf(kind)]}/${ownerOf(ownerId)}`

  const relativeOf = (path: string): string => {
    const [prefix, owner, ...rest] = path.split('/')
    if (prefix == null || owner == null || owner === '' || rest.length === 0 || rest.join('/') === ''
      || !MATERIALS_BATCH_PREFIXES.includes(prefix)) {
      return path
    }

    return rest.join('/')
  }

  const cardDirOf = (code: string): string => `${MATERIALS_CARDS_DIR}/${segmentOf(code, CARD_CODE_MAX, 'a card code')}`

  const editableStatus = (status: string): boolean => MATERIALS_BATCH_EDITABLE_STATUSES.includes(status)

  return {
    limitsOf, linkLimitsOf, policyOf, purposeOf, researchPurposeOf, prefixOf, relativeOf, cardDirOf, editableStatus,
  }
}

export const materialsBatchHelper = createMaterialsBatchHelper()

import { normalizeMapName } from '../Profile/normalize.ts'
import type { MapKind, Profile, RuleId, RuleSeverity } from '../Profile/types.ts'
import { applyPackingEdit } from './packingDraft.ts'

export type DraftField = string

export interface DraftEditResult {
  draft: Profile
  error: string | null
}

const MAP_KINDS: readonly MapKind[] = [
  'BaseColor', 'Normal', 'Roughness', 'Metallic', 'AO', 'Emissive', 'Opacity',
]
const RULE_IDS: readonly RuleId[] = [
  'resolution', 'powerOfTwo', 'documentFormat', 'requiredMaps',
  'assetNaming', 'layerNaming', 'outputAlpha', 'documentAlphaChannels',
]
const SEVERITIES: readonly RuleSeverity[] = ['error', 'warning', 'off']

function invalid(draft: Profile, error: string): DraftEditResult {
  return { draft, error }
}

function integer(field: string, value: string): number | string {
  return /^-?\d+$/.test(value) ? Number(value) : `${field} must be an integer`
}

function isMapKind(value: string): value is MapKind {
  return MAP_KINDS.includes(value as MapKind)
}

function orderedMaps(required: MapKind[], optional: MapKind[]): [MapKind[], MapKind[]] {
  return [
    MAP_KINDS.filter((map) => required.includes(map)),
    MAP_KINDS.filter((map) => optional.includes(map)),
  ]
}

function updateMapStatus(draft: Profile, map: MapKind, status: string): DraftEditResult {
  if (status !== 'required' && status !== 'optional' && status !== 'ignored') {
    return invalid(draft, `maps.${map} has an invalid value ${status}`)
  }
  let required = draft.requiredMaps.filter((item) => item !== map)
  let optional = draft.optionalMaps.filter((item) => item !== map)
  if (status === 'required') required = [...required, map]
  if (status === 'optional') optional = [...optional, map]
  const [requiredMaps, optionalMaps] = orderedMaps(required, optional)
  return {
    draft: { ...draft, requiredMaps, optionalMaps },
    error: null,
  }
}

function outputExists(draft: Profile, key: string): boolean {
  return draft.outputs.some((output) => output.outputKey === key)
}

function updateOutputField(draft: Profile, field: string, value: string): DraftEditResult | null {
  const textureMatch = /^naming\.textureNames\.(.+)$/.exec(field)
  if (textureMatch) {
    const key = textureMatch[1]
    if (!outputExists(draft, key)) return invalid(draft, `unknown output ${key}`)
    return {
      draft: { ...draft, naming: { ...draft.naming, textureNames: { ...draft.naming.textureNames, [key]: value } } },
      error: null,
    }
  }
  const colorMatch = /^export\.colorSpace\.(.+)$/.exec(field)
  if (colorMatch) {
    const key = colorMatch[1]
    if (!outputExists(draft, key)) return invalid(draft, `unknown output ${key}`)
    if (value !== 'sRGB' && value !== 'linear') {
      return invalid(draft, `${field} has an invalid value ${value}`)
    }
    return {
      draft: { ...draft, export: { ...draft.export, colorSpace: { ...draft.export.colorSpace, [key]: value } } },
      error: null,
    }
  }
  const alphaMatch = /^alphaPolicy\.(.+)$/.exec(field)
  if (alphaMatch) {
    const key = alphaMatch[1]
    if (!outputExists(draft, key)) return invalid(draft, `unknown output ${key}`)
    if (value !== 'forbidden' && value !== 'allowed' && value !== 'required') {
      return invalid(draft, `${field} has an invalid value ${value}`)
    }
    return {
      draft: { ...draft, alphaPolicy: { ...draft.alphaPolicy, [key]: value } },
      error: null,
    }
  }
  return null
}

function updateAlias(draft: Profile, field: string, value: string): DraftEditResult | null {
  if (field === 'mapAliases.add') {
    const key = normalizeMapName(value)
    if (key === '') return invalid(draft, 'alias must not be empty')
    if (Object.hasOwn(draft.mapAliases, key)) return invalid(draft, `alias ${key} already exists`)
    return { draft: { ...draft, mapAliases: { ...draft.mapAliases, [key]: 'BaseColor' } }, error: null }
  }
  const remove = /^mapAliases\.remove\.(.+)$/.exec(field)
  if (remove) {
    const key = remove[1]
    if (!Object.hasOwn(draft.mapAliases, key)) return invalid(draft, `alias ${key} does not exist`)
    const mapAliases = { ...draft.mapAliases }
    delete mapAliases[key]
    return { draft: { ...draft, mapAliases }, error: null }
  }
  const set = /^mapAliases\.set\.(.+)$/.exec(field)
  if (set) {
    const key = set[1]
    if (!isMapKind(value)) return invalid(draft, `${field} has an invalid value ${value}`)
    return { draft: { ...draft, mapAliases: { ...draft.mapAliases, [key]: value } }, error: null }
  }
  return null
}

function updateEnumField(draft: Profile, field: string, value: string): DraftEditResult | null {
  const map = /^maps\.(.+)$/.exec(field)
  if (map) {
    if (!isMapKind(map[1])) return invalid(draft, `${field} has an invalid value ${value}`)
    return updateMapStatus(draft, map[1], value)
  }
  const rule = /^ruleSeverity\.(.+)$/.exec(field)
  if (rule) {
    if (!RULE_IDS.includes(rule[1] as RuleId) || !SEVERITIES.includes(value as RuleSeverity)) {
      return invalid(draft, `${field} has an invalid value ${value}`)
    }
    return { draft: { ...draft, ruleSeverity: { ...draft.ruleSeverity, [rule[1]]: value as RuleSeverity } }, error: null }
  }
  return updateOutputField(draft, field, value)
}

/** フォームから届く1項目を、元の draft を変更せずに適用する。 */
export function applyDraftEdit(draft: Profile, field: DraftField, value: string): DraftEditResult {
  if (field.startsWith('packing.')) return applyPackingEdit(draft, field.slice('packing.'.length), value)
  const output = updateOutputField(draft, field, value)
  if (output) return output
  const alias = updateAlias(draft, field, value)
  if (alias) return alias
  const map = updateEnumField(draft, field, value)
  if (map) return map

  if (field === 'id' || field === 'displayName') return { draft: { ...draft, [field]: value }, error: null }
  if (field === 'naming.assetPattern') {
    return { draft: { ...draft, naming: { ...draft.naming, assetPattern: value } }, error: null }
  }
  if (field === 'export.relativePath') {
    return { draft: { ...draft, export: { ...draft.export, relativePath: value } }, error: null }
  }
  if (field === 'maxSize' || field === 'minSize' || field === 'export.jpegQuality') {
    const parsed = integer(field, value)
    if (typeof parsed !== 'number') return invalid(draft, parsed)
    if (field === 'export.jpegQuality') {
      return { draft: { ...draft, export: { ...draft.export, jpegQuality: parsed } }, error: null }
    }
    return { draft: { ...draft, [field]: parsed }, error: null }
  }
  if (field === 'allowedSizes') {
    if (value.trim() === '') return { draft: { ...draft, allowedSizes: null }, error: null }
    const items = value.split(',').map((item) => item.trim())
    if (!items.every((item) => /^-?\d+$/.test(item))) {
      return invalid(draft, 'allowedSizes must be a comma-separated list of integers')
    }
    return { draft: { ...draft, allowedSizes: items.map(Number) }, error: null }
  }
  if (field === 'requirePowerOfTwo' || field === 'requireSquare') {
    if (value !== 'on' && value !== 'off') return invalid(draft, `${field} must be on or off`)
    return { draft: { ...draft, [field]: value === 'on' }, error: null }
  }
  if (field === 'powerOfTwoRounding' || field === 'normalFormat' || field === 'export.format') {
    const allowed = field === 'powerOfTwoRounding'
      ? ['down', 'up', 'nearest'] : field === 'normalFormat' ? ['DirectX', 'OpenGL'] : ['png', 'jpeg']
    if (!allowed.includes(value)) return invalid(draft, `${field} has an invalid value ${value}`)
    if (field === 'export.format') return { draft: { ...draft, export: { ...draft.export, format: value as Profile['export']['format'] } }, error: null }
    return { draft: { ...draft, [field]: value } as Profile, error: null }
  }
  if (field === 'bitsPerChannel') {
    if (value !== '8' && value !== '16') return invalid(draft, `${field} has an invalid value ${value}`)
    return { draft: { ...draft, bitsPerChannel: Number(value) as 8 | 16 }, error: null }
  }
  if (field === 'export.overwritePolicy') {
    if (value !== 'overwrite' && value !== 'skip') return invalid(draft, `${field} has an invalid value ${value}`)
    return { draft: { ...draft, export: { ...draft.export, overwritePolicy: value } }, error: null }
  }
  return invalid(draft, `unknown draft field ${field}`)
}

import type { ChannelSource, MapKind, Profile } from '../Profile/types.ts'
import type { DraftEditResult } from './profileDraft.ts'

const MAP_KINDS: readonly MapKind[] = [
  'BaseColor', 'Normal', 'Roughness', 'Metallic', 'AO', 'Emissive', 'Opacity',
]
const EXTRACT_MODES = ['luminance', 'red'] as const
const CHANNELS = ['r', 'g', 'b', 'a'] as const
type Channel = (typeof CHANNELS)[number]

function invalid(draft: Profile, error: string): DraftEditResult {
  return { draft, error }
}

function isMapKind(value: string): value is MapKind {
  return MAP_KINDS.includes(value as MapKind)
}

function integer(field: string, value: string): number | string {
  return /^-?\d+$/.test(value) ? Number(value) : `${field} must be an integer`
}

function replaceChannel(
  draft: Profile,
  index: number,
  channel: Channel,
  source: ChannelSource | null,
): DraftEditResult {
  const recipe = draft.packing[index]
  const nextRecipe = { ...recipe, [channel]: source } as Profile['packing'][number]
  const packing = draft.packing.slice()
  packing[index] = nextRecipe
  return { draft: { ...draft, packing }, error: null }
}

function sourceError(draft: Profile, channel: Channel, kind: 'map' | 'constant'): DraftEditResult {
  return invalid(draft, `channel ${channel} is not a ${kind} source`)
}

/** field は 'packing.' を除いた残り(例 '0.r.map')を受け取る。 */
export function applyPackingEdit(draft: Profile, rest: string, value: string): DraftEditResult {
  const parts = rest.split('.')
  const indexText = parts[0] ?? ''
  const index = Number(indexText)
  if (!/^\d+$/.test(indexText) || !Number.isSafeInteger(index) || index >= draft.packing.length) {
    return invalid(draft, `packing index ${indexText} is out of range`)
  }
  const channel = parts[1] as Channel
  const property = parts[2] ?? ''
  if (!CHANNELS.includes(channel) || parts.length !== 3) {
    return invalid(draft, `unknown draft field packing.${rest}`)
  }
  const field = `packing.${rest}`
  const current = draft.packing[index][channel]

  if (property === 'kind') {
    if (value !== 'map' && value !== 'constant' && value !== 'none') {
      return invalid(draft, `${field} has an invalid value ${value}`)
    }
    if (value === 'none') {
      if (channel !== 'a') return invalid(draft, `channel ${channel} cannot be none`)
      return replaceChannel(draft, index, channel, null)
    }
    if (value === 'map') {
      if (current?.kind === 'map') return replaceChannel(draft, index, channel, current)
      return replaceChannel(draft, index, channel, {
        kind: 'map', map: 'BaseColor', extract: 'luminance', invert: false, fallback: 0,
      })
    }
    if (current?.kind === 'constant') return replaceChannel(draft, index, channel, current)
    return replaceChannel(draft, index, channel, { kind: 'constant', value: 0 })
  }

  if (property === 'map' || property === 'extract' || property === 'invert' || property === 'fallback') {
    if (current?.kind !== 'map') return sourceError(draft, channel, 'map')
    if (property === 'map') {
      if (!isMapKind(value)) return invalid(draft, `${field} has an invalid value ${value}`)
      return replaceChannel(draft, index, channel, { ...current, map: value })
    }
    if (property === 'extract') {
      if (!EXTRACT_MODES.includes(value as (typeof EXTRACT_MODES)[number])) {
        return invalid(draft, `${field} has an invalid value ${value}`)
      }
      return replaceChannel(draft, index, channel, {
        ...current, extract: value as (typeof EXTRACT_MODES)[number],
      })
    }
    if (property === 'invert') {
      if (value !== 'on' && value !== 'off') return invalid(draft, `${field} must be on or off`)
      return replaceChannel(draft, index, channel, { ...current, invert: value === 'on' })
    }
    const parsed = integer(field, value)
    if (typeof parsed !== 'number') return invalid(draft, parsed)
    return replaceChannel(draft, index, channel, { ...current, fallback: parsed })
  }

  if (property === 'value') {
    if (current?.kind !== 'constant') return sourceError(draft, channel, 'constant')
    const parsed = integer(field, value)
    if (typeof parsed !== 'number') return invalid(draft, parsed)
    return replaceChannel(draft, index, channel, { ...current, value: parsed })
  }
  return invalid(draft, `unknown draft field ${field}`)
}

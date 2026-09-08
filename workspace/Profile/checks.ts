import { normalizeMapName } from './normalize.ts'
import type { MapKind, RuleId } from './types.ts'

const MAP_KINDS: readonly MapKind[] = [
  'BaseColor', 'Normal', 'Roughness', 'Metallic', 'AO', 'Emissive', 'Opacity',
]
const RULE_IDS: readonly RuleId[] = [
  'resolution', 'powerOfTwo', 'documentFormat', 'assetNaming',
  'layerNaming', 'requiredMaps', 'outputAlpha', 'documentAlphaChannels',
]
const EXTRACT_MODES = ['luminance', 'red'] as const
const ALPHA_POLICIES = ['forbidden', 'allowed', 'required'] as const

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isMapKind(value: unknown): value is MapKind {
  return typeof value === 'string' && MAP_KINDS.includes(value as MapKind)
}

function describe(value: unknown): string {
  return typeof value === 'string' ? value : String(value)
}

function checkMapList(p: Record<string, unknown>, key: 'requiredMaps' | 'optionalMaps'): string[] {
  const errors: string[] = []
  const value = p[key]
  if (!Array.isArray(value)) return [`${key} must be an array`]
  const seen = new Set<unknown>()
  for (const map of value) {
    if (!isMapKind(map)) errors.push(`${key} contains unknown map ${describe(map)}`)
    if (seen.has(map)) errors.push(`${key} contains duplicate map ${describe(map)}`)
    seen.add(map)
  }
  return errors
}

export function checkSizes(p: Record<string, unknown>): string[] {
  const errors: string[] = []
  const max = p.maxSize
  const min = p.minSize
  for (const [key, value] of [['maxSize', max], ['minSize', min]] as const) {
    if (typeof value !== 'number' || !Number.isInteger(value) || value <= 0) {
      errors.push(`${key} must be a positive integer`)
    }
  }
  if (typeof max === 'number' && typeof min === 'number' && max < min) {
    errors.push('maxSize must be greater than or equal to minSize')
  }
  if (typeof p.requirePowerOfTwo !== 'boolean') {
    errors.push('requirePowerOfTwo must be a boolean')
  } else if (p.requirePowerOfTwo && typeof max === 'number' && Number.isInteger(max)
    && max > 0 && !Number.isInteger(Math.log2(max))) {
    errors.push('maxSize must be a power of two when requirePowerOfTwo is true')
  }
  if (p.powerOfTwoRounding !== 'down' && p.powerOfTwoRounding !== 'up'
    && p.powerOfTwoRounding !== 'nearest') {
    errors.push('powerOfTwoRounding must be down, up, or nearest')
  }
  return errors
}

export function checkMaps(p: Record<string, unknown>): string[] {
  const errors = [
    ...checkMapList(p, 'requiredMaps'),
    ...checkMapList(p, 'optionalMaps'),
  ]
  const required = Array.isArray(p.requiredMaps) ? p.requiredMaps : []
  const optional = Array.isArray(p.optionalMaps) ? p.optionalMaps : []
  for (const map of required) {
    if (optional.includes(map)) errors.push(`map ${describe(map)} occurs in both requiredMaps and optionalMaps`)
  }
  if (!isRecord(p.mapAliases)) {
    errors.push('mapAliases must be an object')
    return errors
  }
  for (const [key, value] of Object.entries(p.mapAliases)) {
    if (normalizeMapName(key) !== key) errors.push(`mapAliases key ${key} is not normalized`)
    if (!isMapKind(value)) errors.push(`mapAliases value for ${key} is not a MapKind`)
  }
  return errors
}

function checkChannel(value: unknown, path: string): string[] {
  if (!isRecord(value)) return [`${path} must be a channel source`]
  if (value.kind === 'constant') {
    if (typeof value.value !== 'number' || !Number.isInteger(value.value)
      || value.value < 0 || value.value > 255) {
      return [`${path}.value must be an integer from 0 to 255`]
    }
    return []
  }
  if (value.kind !== 'map') return [`${path}.kind is invalid`]
  const errors: string[] = []
  if (!isMapKind(value.map)) errors.push(`${path}.map is invalid`)
  if (!EXTRACT_MODES.includes(value.extract as (typeof EXTRACT_MODES)[number])) {
    errors.push(`${path}.extract is invalid`)
  }
  if (typeof value.invert !== 'boolean') errors.push(`${path}.invert must be a boolean`)
  if (typeof value.fallback !== 'number' || !Number.isInteger(value.fallback)
    || value.fallback < 0 || value.fallback > 255) {
    errors.push(`${path}.fallback must be an integer from 0 to 255`)
  }
  return errors
}

function checkRecipe(value: unknown, path: string, outputKeys: Set<string>): string[] {
  if (!isRecord(value)) return [`${path} must be an object`]
  const errors: string[] = []
  if (typeof value.outputKey !== 'string' || value.outputKey.length === 0) {
    errors.push(`${path}.outputKey must be a non-empty string`)
  } else if (!outputKeys.has(value.outputKey)) {
    errors.push(`packing outputKey ${value.outputKey} has no matching output`)
  }
  for (const channel of ['r', 'g', 'b'] as const) errors.push(...checkChannel(value[channel], `${path}.${channel}`))
  if (value.a !== null) errors.push(...checkChannel(value.a, `${path}.a`))
  return errors
}

export function checkOutputs(p: Record<string, unknown>): string[] {
  const errors: string[] = []
  const outputs = p.outputs
  const packing = p.packing
  const outputKeys = new Set<string>()
  if (!Array.isArray(outputs)) {
    errors.push('outputs must be an array')
  } else {
    for (const [index, output] of outputs.entries()) {
      const path = `outputs[${index}]`
      if (!isRecord(output)) {
        errors.push(`${path} must be an object`)
        continue
      }
      const key = output.outputKey
      if (typeof key !== 'string' || key.length === 0) {
        errors.push(`${path}.outputKey must be a non-empty string`)
      } else if (outputKeys.has(key)) {
        errors.push(`outputs contains duplicate outputKey ${key}`)
      } else {
        outputKeys.add(key)
      }
      if (!isRecord(output.source)) {
        errors.push(`${path}.source must be an object`)
      } else if (output.source.kind === 'map') {
        if (!isMapKind(output.source.map)) errors.push(`${path}.source.map is invalid`)
      } else if (output.source.kind === 'packed') {
        const indexValue = output.source.recipeIndex
        if (typeof indexValue !== 'number' || !Number.isInteger(indexValue)
          || !Array.isArray(packing) || indexValue < 0 || indexValue >= packing.length) {
          errors.push(`output ${String(key)} has an out-of-range recipeIndex`)
        }
      } else {
        errors.push(`${path}.source.kind is invalid`)
      }
    }
  }
  if (!Array.isArray(packing)) {
    errors.push('packing must be an array')
  } else {
    for (const [index, recipe] of packing.entries()) {
      errors.push(...checkRecipe(recipe, `packing[${index}]`, outputKeys))
    }
  }
  const naming = isRecord(p.naming) && isRecord(p.naming.textureNames) ? p.naming.textureNames : null
  const colors = isRecord(p.export) && isRecord(p.export.colorSpace) ? p.export.colorSpace : null
  const alpha = isRecord(p.alphaPolicy) ? p.alphaPolicy : null
  for (const key of outputKeys) {
    if (!naming || !Object.hasOwn(naming, key)) errors.push(`output ${key} is missing from naming.textureNames`)
    if (!colors || !Object.hasOwn(colors, key)) errors.push(`output ${key} is missing from export.colorSpace`)
    if (!alpha || !Object.hasOwn(alpha, key)) errors.push(`output ${key} is missing from alphaPolicy`)
  }
  return errors
}

export function checkNamingAndExport(p: Record<string, unknown>): string[] {
  const errors: string[] = []
  if (!isRecord(p.naming)) {
    errors.push('naming must be an object')
  } else {
    if (typeof p.naming.assetPattern !== 'string' || !/\{[^{}]+\}/.test(p.naming.assetPattern)) {
      errors.push('naming.assetPattern must contain a placeholder')
    }
    if (!isRecord(p.naming.textureNames)) errors.push('naming.textureNames must be an object')
    else for (const [key, value] of Object.entries(p.naming.textureNames)) {
      if (typeof value !== 'string') errors.push(`naming.textureNames.${key} must be a string`)
    }
  }
  if (!isRecord(p.export)) {
    errors.push('export must be an object')
    return errors
  }
  if (p.export.format !== 'png') errors.push('export.format must be png')
  if (typeof p.export.relativePath !== 'string') {
    errors.push('export.relativePath must be a string')
  } else if (p.export.relativePath.startsWith('/') || p.export.relativePath.endsWith('/')
    || p.export.relativePath.split('/').includes('..')) {
    errors.push('export.relativePath must be a relative path without .. segments')
  }
  if (!isRecord(p.export.colorSpace)) {
    errors.push('export.colorSpace must be an object')
  } else for (const [key, value] of Object.entries(p.export.colorSpace)) {
    if (value !== 'sRGB' && value !== 'linear') errors.push(`export.colorSpace.${key} is invalid`)
  }
  if (!isRecord(p.alphaPolicy)) {
    errors.push('alphaPolicy must be an object')
  } else for (const [key, value] of Object.entries(p.alphaPolicy)) {
    if (!ALPHA_POLICIES.includes(value as (typeof ALPHA_POLICIES)[number])) {
      errors.push(`alphaPolicy.${key} is invalid`)
    }
  }
  return errors
}

export function checkRules(p: Record<string, unknown>): string[] {
  if (!isRecord(p.enabledRules)) return ['enabledRules must be an object']
  const errors: string[] = []
  const known = new Set<string>(RULE_IDS)
  for (const [key, value] of Object.entries(p.enabledRules)) {
    if (!known.has(key)) errors.push(`enabledRules contains unknown rule ${key}`)
    if (typeof value !== 'boolean') errors.push(`enabledRules.${key} must be a boolean`)
  }
  for (const key of RULE_IDS) if (!Object.hasOwn(p.enabledRules, key)) {
    errors.push(`enabledRules is missing rule ${key}`)
  }
  return errors
}

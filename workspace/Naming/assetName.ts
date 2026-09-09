import type { AssetNameProblem, NameSuggestion } from './types.ts'
import { templateTokens } from './template.ts'

const WORKING_TOKEN = /^(final|fin|new|old|copy|test|wip|tmp|temp|back|backup)\d*$/
const VERSION_TOKEN = /^v\d+$/
const NUMBER_TOKEN = /^\d+$/

function splitName(name: string): string[] {
  return name === '' ? [] : name.split('_')
}

function startsWithLowercaseLetter(token: string): boolean {
  return /^[a-z]/.test(token)
}

function isWorkingToken(token: string): boolean {
  const normalized = token.toLowerCase()
  return WORKING_TOKEN.test(normalized)
    || VERSION_TOKEN.test(normalized)
    || NUMBER_TOKEN.test(normalized)
}

type NormalizedName = {
  tokens: string[]
  originalCount: number
  removedIndices: number[]
}

function normalizedName(name: string): NormalizedName {
  let normalized = name.replace(/[\s\-.]+/g, '_')
  normalized = normalized.replace(/[^A-Za-z0-9_]/g, '')
  normalized = normalized.replace(/_+/g, '_').replace(/^_+|_+$/g, '')
  if (normalized === '') {
    return { tokens: [], originalCount: 0, removedIndices: [] }
  }

  const tokens = normalized.split('_')
  const removedIndices = tokens.flatMap((token, index) => (
    isWorkingToken(token) ? [index] : []
  ))
  const kept = tokens.filter((token) => !isWorkingToken(token))
  const source = kept.length === 0 ? tokens : kept
  return {
    tokens: source.map(toPascalToken),
    originalCount: tokens.length,
    removedIndices: kept.length === 0 ? [] : removedIndices,
  }
}

function toPascalToken(token: string): string {
  if (/^[0-9]/.test(token) || /[A-Z]/.test(token)) return token
  return token[0].toUpperCase() + token.slice(1)
}

/** List naming-rule problems in the specified, stable order. */
export function checkAssetName(name: string, pattern: string): AssetNameProblem[] {
  const problems: AssetNameProblem[] = []
  const tokens = splitName(name)
  const workingTokens = name === '' ? [] : name.split(/[\s._-]+/)
  const expectedCount = templateTokens(pattern).length

  if (/[^A-Za-z0-9_]/.test(name)) problems.push('illegalChar')
  if (tokens.some(startsWithLowercaseLetter)) {
    problems.push('case')
  }
  if (tokens.length !== expectedCount) problems.push('tokenCount')
  if (workingTokens.some(isWorkingToken)) problems.push('workingSuffix')
  return problems
}

/** Normalize an asset name and report missing pattern tokens when it is short. */
export function suggestAssetName(name: string, pattern: string): NameSuggestion {
  const normalized = normalizedName(name)
  const tokens = normalized.tokens
  const tokenNames = templateTokens(pattern)
  const partial = tokens.join('_')
  const missingCount = tokenNames.length - tokens.length

  if (missingCount > 0) {
    const missingTokens = normalized.removedIndices.length > 0
      && normalized.originalCount === tokenNames.length
      ? normalized.removedIndices.map((index) => tokenNames[index])
      : tokenNames.slice(-missingCount)
    return {
      kind: 'incomplete',
      partial,
      missingTokens,
    }
  }
  return { kind: 'confident', name: partial }
}

export type NameSuggestion =
  | { kind: 'confident'; name: string }
  | { kind: 'incomplete'; partial: string; missingTokens: string[] }

export type AssetNameProblem = 'illegalChar' | 'case' | 'tokenCount' | 'workingSuffix'

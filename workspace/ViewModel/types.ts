import type { DocumentSnapshot, TextureSet } from '../AssetModel/types.ts'
import type { ExportOverrides, ExportPlan } from '../ExportPlan/types.ts'
import type { Profile, RuleId } from '../Profile/types.ts'
import type { Issue, Severity, ValidationResult } from '../Validation/types.ts'

export type TabId = 'check' | 'export' | 'settings'
export type Tone = 'pass' | 'warn' | 'error' | 'info'

export interface AppState {
  activeTab: TabId
  profile: Profile
  availableProfiles: { id: string; displayName: string }[]
  snapshot: DocumentSnapshot | null
  textureSet: TextureSet | null
  validation: ValidationResult | null
  plan: ExportPlan | null
  overrides: ExportOverrides
  expandedIssueIds: string[]
  exportRootLabel: string | null
  busy: { label: string; done: number; total: number } | null
  lastExport: { ok: number; failed: number; files: string[] } | null
}

export interface BadgeVM { symbol: '✓' | '⚠' | '✕' | '●'; tone: Tone }
export interface FixVM { label: string; destructive: boolean; issueId: string; fixIndex: number }
export interface IssueVM {
  id: string
  badge: BadgeVM
  title: string
  detail: string
  expanded: boolean
  /** kind:'manual' を含まない。fixIndex は Issue.fixes 内の元の添字を保つ。 */
  fixes: FixVM[]
  /** kind:'manual' の instruction を Issue.fixes の出現順に並べたもの。 */
  manualInstructions: string[]
}
export interface TextureRowVM { label: string; badge: BadgeVM; note: string }

export interface CheckViewModel {
  emptyMessage: string | null
  profileLine: string
  assetName: string
  documentLine: string
  resolutionLine: string
  textureSetRows: TextureRowVM[]
  headline: { text: string; tone: Tone }
  summaryLine: string
  issues: IssueVM[]
  validateEnabled: boolean
  fixSafeEnabled: boolean
}

export interface ExportRowVM {
  outputKey: string
  fileName: string
  sizeLine: string
  colorSpaceLine: string
  statusLabel: string
  statusTone: Tone
  noteLines: string[]
}
export interface PackingRowVM { channel: 'R' | 'G' | 'B' | 'A'; description: string }
export interface PackingVM { outputKey: string; rows: PackingRowVM[] }

export interface ExportViewModel {
  emptyMessage: string | null
  assetName: string
  destinationLine: string
  rootChosen: boolean
  packings: PackingVM[]
  items: ExportRowVM[]
  excluded: { outputKey: string; reason: string }[]
  blockedMessage: string | null
  countLine: string
  previewEnabled: boolean
  exportEnabled: boolean
  progress: { label: string; done: number; total: number } | null
  lastExportLines: string[]
}

export interface RuleToggleVM { ruleId: RuleId; label: string; enabled: boolean }
export interface SettingsViewModel {
  profileOptions: { id: string; displayName: string; selected: boolean }[]
  ruleToggles: RuleToggleVM[]
  maxSizeLine: string
  powerOfTwoLine: string
  normalFormatLine: string
  exportFormatLine: string
  destinationLine: string
  packingSummaryLines: string[]
}

export type { Issue, Severity }

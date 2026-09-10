import type { DocumentSnapshot, TextureSet } from '../AssetModel/types.ts'
import type { ExportOverrides, ExportPlan } from '../ExportPlan/types.ts'
import type { Profile, RuleId, RuleSeverity } from '../Profile/types.ts'
import type { Issue, Severity, ValidationResult } from '../Validation/types.ts'

export type TabId = 'check' | 'export' | 'settings'
export type Tone = 'pass' | 'warn' | 'error' | 'info'

export interface ExportFailureVM {
  /** 失敗した項目の相対パス。項目を特定できない全体失敗なら空文字 */
  relativePath: string
  message: string
}

export interface AppState {
  activeTab: TabId
  profile: Profile
  /** builtin が true の項目は編集・削除できない */
  availableProfiles: { id: string; displayName: string; builtin: boolean }[]
  snapshot: DocumentSnapshot | null
  textureSet: TextureSet | null
  validation: ValidationResult | null
  plan: ExportPlan | null
  overrides: ExportOverrides
  expandedIssueIds: string[]
  exportRootLabel: string | null
  busy: { label: string; done: number; total: number } | null
  lastExport: {
    ok: number
    failed: number
    files: string[]
    /** plan.items と同じ順序。失敗が無ければ空配列 */
    failures: ExportFailureVM[]
  } | null
  /** 編集中の下書き。null なら閲覧モード */
  draft: Profile | null
  /** 複製して編集を始めた場合は null、既存ユーザープロファイルの編集なら元の id */
  draftOriginalId: string | null
  /** 直近の編集操作・保存試行で出たエラー */
  draftErrors: string[]
}

export interface BadgeVM { symbol: '✓' | '⚠' | '✕' | '●'; tone: Tone }
export interface FixVM { label: string; destructive: boolean; issueId: string; fixIndex: number }
export interface IssueVM {
  id: string
  badge: BadgeVM
  title: string
  detail: string
  /** RULE_LABELS[issue.ruleId]、未知の ruleId では ruleId 自体 */
  ruleLabel: string
  /** Issue.blocksExport をそのまま保持する */
  blocksExport: boolean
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
  /** 直近の書き出しで失敗した項目。未実行・全件成功なら空配列 */
  lastExportFailures: ExportFailureVM[]
}

export interface RuleToggleVM {
  ruleId: RuleId
  label: string
  severity: RuleSeverity
  enabled: boolean
}

export type FieldKind = 'text' | 'number' | 'checkbox' | 'select'

export interface FieldVM {
  /** DraftField 識別子そのもの */
  field: string
  label: string
  kind: FieldKind
  /** text/number/select は現在値の文字列。checkbox は 'on' | 'off' */
  value: string
  /** select のときのみ。value は applyDraftEdit が受け付ける値そのもの */
  options?: { value: string; label: string }[]
}

export interface OutputEditVM { outputKey: string; fields: FieldVM[] }
export interface AliasEditVM { key: string; mapField: FieldVM; removeField: string }
export interface ChannelEditVM {
  channel: 'R' | 'G' | 'B' | 'A'
  /** channelDescription() の結果 */
  summary: string
  fields: FieldVM[]
}
export interface PackingEditVM { outputKey: string; channels: ChannelEditVM[] }

export interface ProfileEditViewModel {
  /** 例: '新規プロファイル' (draftOriginalId が null) / '編集: <displayName>' */
  title: string
  general: FieldVM[]
  maps: FieldVM[]
  rules: FieldVM[]
  exportFields: FieldVM[]
  outputs: OutputEditVM[]
  aliases: AliasEditVM[]
  addAliasField: FieldVM
  packing: PackingEditVM[]
  errors: string[]
}

export interface SettingsViewModel {
  profileOptions: { id: string; displayName: string; selected: boolean }[]
  currentIsUser: boolean
  editing: boolean
  edit: ProfileEditViewModel | null
  ruleToggles: RuleToggleVM[]
  maxSizeLine: string
  allowedSizesLine: string
  powerOfTwoLine: string
  squareLine: string
  bitDepthLine: string
  normalFormatLine: string
  exportFormatLine: string
  overwriteLine: string
  destinationLine: string
  packingSummaryLines: string[]
}

export type { Issue, Severity }

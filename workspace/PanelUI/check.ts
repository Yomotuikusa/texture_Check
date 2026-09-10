import { serializeAction, type PanelAction } from './actions.ts'
import { escapeAttr, escapeHtml } from './escape.ts'
import type { CheckViewModel, IssueVM, TextureRowVM } from '../ViewModel/types.ts'

function actionAttr(action: PanelAction): string {
  return `data-action="${escapeAttr(serializeAction(action))}"`
}

function toneClass(tone: string): string {
  return `tone-${escapeAttr(tone)}`
}

function renderTextureRow(row: TextureRowVM): string {
  return `<div class="texture-row"><div class="row-main"><span class="badge ${toneClass(row.badge.tone)}">${escapeHtml(row.badge.symbol)}</span><strong>${escapeHtml(row.label)}</strong><span class="note">${escapeHtml(row.note)}</span></div></div>`
}

function renderFix(fix: IssueVM['fixes'][number]): string {
  const { issueId, fixIndex, label, destructive } = fix
  const destructiveAttr = destructive ? ' data-destructive="true"' : ''
  return `<button class="fix-button" ${actionAttr({ type: 'applyFix', issueId, fixIndex })}${destructiveAttr}>${escapeHtml(label)}</button>`
}

function renderIssue(issue: IssueVM): string {
  const fixes = issue.expanded && issue.fixes.length > 0
    ? `<div class="actions issue-fixes">${issue.fixes.map(renderFix).join('')}</div>`
    : ''
  const manualFixes = issue.expanded && issue.manualInstructions.length > 0
    ? `<ul class="manual-fixes">${issue.manualInstructions.map((instruction) => `<li class="manual-fix">手動対応: ${escapeHtml(instruction)}</li>`).join('')}</ul>`
    : ''
  const detail = issue.expanded
    ? `<p class="detail">${escapeHtml(issue.detail)}</p>${manualFixes}${fixes}`
    : ''
  const blockLabel = issue.blocksExport
    ? '<span class="issue-blocks tone-error">書き出し不可</span>'
    : ''
  return `<article class="issue" data-issue-id="${escapeAttr(issue.id)}"><button class="issue-toggle" ${actionAttr({ type: 'toggleIssue', issueId: issue.id })}><span class="badge ${toneClass(issue.badge.tone)}">${escapeHtml(issue.badge.symbol)}</span><span>${escapeHtml(issue.title)}</span><span class="issue-rule">${escapeHtml(issue.ruleLabel)}</span>${blockLabel}</button>${detail}</article>`
}

export function renderCheckTab(vm: CheckViewModel): string {
  if (vm.emptyMessage !== null) {
    return `<section class="check-tab empty"><p class="empty-message">${escapeHtml(vm.emptyMessage)}</p></section>`
  }

  const validateDisabled = vm.validateEnabled ? '' : ' disabled'
  const fixDisabled = vm.fixSafeEnabled ? '' : ' disabled'
  const rows = vm.textureSetRows.map(renderTextureRow).join('')
  const issues = vm.issues.length === 0
    ? '<p class="muted">問題はありません</p>'
    : vm.issues.map(renderIssue).join('')
  return `<section class="check-tab">
  <section class="section doc-summary">
    <h2 class="section-title">CHECK</h2>
    <p class="meta">${escapeHtml(vm.profileLine)}</p>
    <p class="meta">アセット: ${escapeHtml(vm.assetName)}</p>
    <p class="meta">ドキュメント: ${escapeHtml(vm.documentLine)}</p>
    <p class="meta">解像度: ${escapeHtml(vm.resolutionLine)}</p>
    <div class="texture-rows">${rows}</div>
    <p class="headline ${toneClass(vm.headline.tone)}">${escapeHtml(vm.headline.text)}</p>
    <p class="meta">${escapeHtml(vm.summaryLine)}</p>
    <div class="actions">
      <button class="validate-button" ${actionAttr({ type: 'validate' })}${validateDisabled}>Validate</button>
      <button class="fix-safe-button" ${actionAttr({ type: 'fixSafe' })}${fixDisabled}>Safe fixes</button>
    </div>
  </section>
  <section class="section issues-section"><h2 class="section-title">Issues</h2>${issues}</section>
</section>`
}

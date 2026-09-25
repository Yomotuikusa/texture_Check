import { escapeAttr, escapeHtml } from './escape.ts'
import { renderButton } from './button.ts'
import { toneClass } from './markup.ts'
import type { CheckViewModel, IssueVM, TextureRowVM } from '../ViewModel/types.ts'

function renderTextureRow(row: TextureRowVM): string {
  return `<div class="texture-row"><div class="row-main"><span class="badge ${toneClass(row.badge.tone)}">${escapeHtml(row.badge.symbol)}</span><strong>${escapeHtml(row.label)}</strong><span class="note">${escapeHtml(row.note)}</span></div></div>`
}

function renderFix(fix: IssueVM['fixes'][number]): string {
  const { issueId, fixIndex, label, destructive } = fix
  const destructiveAttr = destructive ? ' data-destructive="true"' : ''
  return renderButton('btn fix-button', { type: 'applyFix', issueId, fixIndex }, escapeHtml(label), { extraAttrs: destructiveAttr })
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
  const toggleContent = `<span class="badge ${toneClass(issue.badge.tone)}">${escapeHtml(issue.badge.symbol)}</span><span>${escapeHtml(issue.title)}</span><span class="issue-rule">${escapeHtml(issue.ruleLabel)}</span>${blockLabel}`
  return `<article class="issue" data-issue-id="${escapeAttr(issue.id)}">${renderButton('issue-toggle', { type: 'toggleIssue', issueId: issue.id }, toggleContent)}${detail}</article>`
}

export function renderCheckTab(vm: CheckViewModel): string {
  if (vm.emptyMessage !== null) {
    return `<section class="check-tab empty"><p class="empty-message">${escapeHtml(vm.emptyMessage)}</p></section>`
  }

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
      ${renderButton('btn validate-button', { type: 'validate' }, 'Validate', { disabled: !vm.validateEnabled })}
      ${renderButton('btn fix-safe-button', { type: 'fixSafe' }, 'Safe fixes', { disabled: !vm.fixSafeEnabled })}
    </div>
  </section>
  <section class="section issues-section"><h2 class="section-title">Issues</h2>${issues}</section>
</section>`
}

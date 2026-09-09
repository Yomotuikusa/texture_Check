import { serializeAction, type PanelAction } from './actions.ts'
import { escapeAttr, escapeHtml } from './escape.ts'
import type { ExportRowVM, ExportViewModel, PackingVM } from '../ViewModel/types.ts'

function actionAttr(action: PanelAction): string {
  return `data-action="${escapeAttr(serializeAction(action))}"`
}

function toneClass(tone: string): string {
  return `tone-${escapeAttr(tone)}`
}

function renderPacking(packing: PackingVM): string {
  const rows = packing.rows.map((row) => `<div class="packing-row"><span class="packing-channel">${escapeHtml(row.channel)}</span><span>${escapeHtml(row.description)}</span></div>`).join('')
  return `<div class="packing"><strong>${escapeHtml(packing.outputKey)}</strong>${rows}</div>`
}

function renderExportItem(item: ExportRowVM): string {
  const notes = item.noteLines.map((line) => `<p class="note">${escapeHtml(line)}</p>`).join('')
  return `<article class="export-row"><div class="row-main"><strong>${escapeHtml(item.outputKey)}</strong><span>${escapeHtml(item.fileName)}</span><span class="${toneClass(item.statusTone)}">${escapeHtml(item.statusLabel)}</span></div><p class="meta">${escapeHtml(item.sizeLine)} · ${escapeHtml(item.colorSpaceLine)}</p>${notes}</article>`
}

function renderExportFailure(failure: { relativePath: string; message: string }): string {
  const path = failure.relativePath === '' ? '' : `${escapeHtml(failure.relativePath)}: `
  return `<p class="tone-error">${path}${escapeHtml(failure.message)}</p>`
}

export function renderExportTab(vm: ExportViewModel): string {
  const chooseRoot = `<button class="choose-root-button" ${actionAttr({ type: 'chooseExportRoot' })}>Choose export root</button>`
  const previewDisabled = vm.previewEnabled ? '' : ' disabled'
  const exportDisabled = vm.exportEnabled ? '' : ' disabled'
  const empty = vm.emptyMessage === null ? '' : `<p class="empty-message tone-info">${escapeHtml(vm.emptyMessage)}</p>`
  const items = vm.items.length === 0
    ? '<p class="muted">書き出し項目はありません</p>'
    : vm.items.map(renderExportItem).join('')
  const excluded = vm.excluded.length === 0 ? '' : `<section class="excluded-list"><h3 class="section-title">Excluded</h3>${vm.excluded.map((item) => `<p class="excluded">${escapeHtml(item.outputKey)}: ${escapeHtml(item.reason)}</p>`).join('')}</section>`
  const packings = vm.packings.length === 0 ? '' : `<section class="section packings"><h2 class="section-title">Packing</h2>${vm.packings.map(renderPacking).join('')}</section>`
  const progress = vm.progress === null ? '' : `<div class="progress"><strong>${escapeHtml(vm.progress.label)}</strong> ${vm.progress.done} / ${vm.progress.total}</div>`
  const blocked = vm.blockedMessage === null ? '' : `<p class="tone-error">${escapeHtml(vm.blockedMessage)}</p>`
  const lastExport = vm.lastExportLines.length === 0 && vm.lastExportFailures.length === 0 ? '' : `<section class="section last-export"><h2 class="section-title">Last export</h2>${vm.lastExportLines.map((line) => `<p class="meta">${escapeHtml(line)}</p>`).join('')}${vm.lastExportFailures.map(renderExportFailure).join('')}</section>`
  return `<section class="export-tab">
  <section class="section export-summary">
    <h2 class="section-title">EXPORT</h2>${empty}
    <p class="meta">アセット: ${escapeHtml(vm.assetName)}</p>
    <p class="meta destination">${escapeHtml(vm.destinationLine)}</p>
    <div class="actions">${chooseRoot}<button class="preview-button" ${actionAttr({ type: 'previewExport' })}${previewDisabled}>Preview</button><button class="export-button" ${actionAttr({ type: 'runExport' })}${exportDisabled}>Export</button></div>
    <p class="meta">${escapeHtml(vm.countLine)}</p>${blocked}${progress}
  </section>
  ${packings}
  <section class="section export-items"><h2 class="section-title">Outputs</h2>${items}${excluded}</section>
  ${lastExport}
</section>`
}

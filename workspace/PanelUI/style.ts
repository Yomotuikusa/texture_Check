/** Compact styles for the Photoshop-docked panel. */
export const PANEL_CSS = `
html, body {
  height: 100%;
  margin: 0;
  color: #e8e8e8;
  font-family: system-ui, sans-serif;
  font-size: 12px;
}
#gta-root { display: block; height: 100%; }
.panel { display: flex; flex-direction: column; height: 100%; box-sizing: border-box; padding: 10px; min-width: 260px; }
.tabs { display: flex; flex: 0 0 auto; margin: -2px 0 12px; }
.tab { flex: 1; text-align: center; border-radius: 4px 4px 0 0; padding: 7px 4px 0; color: #999; background: transparent; cursor: pointer; }
.tab[data-active="true"] { color: #fff; font-weight: 600; background: #303030; }
.tab-label { padding-bottom: 6px; }
.tab-indicator { height: 3px; background: transparent; }
.tab[data-active="true"] .tab-indicator { background: #1473e6; }
.tab-content { flex: 1 1 auto; overflow-y: auto; overflow-x: hidden; min-height: 0; }
.section { margin: 8px 0; padding: 9px; background: #303030; border: 1px solid #424242; }
.section-title { margin: 0 0 7px; color: #fff; font-size: 12px; font-weight: 600; }
.meta, .muted, .note { color: #aaa; }
.meta { margin: 3px 0; }
.headline { margin: 8px 0 4px; font-weight: 700; }
.texture-row, .export-row, .issue { padding: 6px 0; border-bottom: 1px solid #414141; }
.texture-row:last-child, .export-row:last-child, .issue:last-child { border-bottom: 0; }
.row-main { display: flex; gap: 7px; align-items: baseline; }
.badge { min-width: 14px; font-weight: 700; }
.detail, .note { margin: 4px 0 0 21px; }
.issue-toggle { display: flex; align-items: center; width: 100%; text-align: left; }
.issue-rule { margin-left: auto; color: #aaa; }
.issue-blocks { margin-left: 7px; white-space: nowrap; }
.manual-fixes { margin: 4px 0 0 21px; padding: 0; color: #aaa; list-style: none; }
.manual-fix { margin: 2px 0; color: #aaa; }
.actions { display: flex; flex-wrap: wrap; margin-top: 10px; }
.actions .btn { margin: 0 8px 8px 0; }
select { box-sizing: border-box; color: #eee; background: #444; border: 1px solid #666; border-radius: 4px; appearance: none; -webkit-appearance: none; padding: 5px 7px; }
.btn { box-sizing: border-box; color: #eee; background: #444; border: 1px solid #666; border-radius: 4px; padding: 6px 12px; cursor: pointer; }
.btn.is-disabled { color: #777; background: #333; border-color: #444; cursor: default; }
.issue-toggle { display: flex; gap: 7px; align-items: baseline; cursor: pointer; }
select { width: 100%; }
.progress { padding: 7px; background: #3c3c3c; }
.excluded { color: #e0aa78; }
.packing-row, .rule-row { display: flex; gap: 7px; padding: 4px 0; }
.packing-channel { width: 14px; font-weight: 700; }
.rule-row { align-items: center; color: #fff; }
.rule-row span { color: #fff; }
.rule-row input { margin: 0 3px 0 0; }
.rule-severity { margin-left: auto; }
.field { display: flex; gap: 7px; align-items: center; padding: 4px 0; }
.field-label { flex: 0 0 9em; }
.field-input { flex: 1; min-width: 0; }
.edit-title { margin: 8px 0; font-size: 14px; }
.edit-errors { margin: 4px 0; padding-left: 20px; }
.edit-error { color: #f18181; margin: 2px 0; }
.edit-output { padding: 4px 0; border-bottom: 1px solid #414141; }
.edit-output:last-child { border-bottom: 0; }
.edit-output h3 { margin: 4px 0; font-size: 12px; }
.edit-alias { display: flex; gap: 7px; align-items: center; padding: 4px 0; }
.edit-alias-key { min-width: 8em; }
.edit-channel { padding: 4px 0; border-top: 1px solid #414141; }
.edit-channel .field { margin-left: 21px; }
.tone-pass { color: #75d18a; }
.tone-warn { color: #e6bd65; }
.tone-error { color: #f18181; }
.tone-info { color: #7db9e8; }
`

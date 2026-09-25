import assert from 'node:assert/strict'
import test from 'node:test'
import { renderButton } from '../button.ts'
import { PANEL_CSS } from '../style.ts'

test('renders enabled buttons with escaped class, action, extra attributes, and raw content', () => {
  const html = renderButton('btn "x', { type: 'validate' }, '<span>Go</span>', {
    extraAttrs: ' data-tab="check"',
  })
  assert.equal(html, '<div class="btn &quot;x" role="button" data-tab="check" data-action="{&quot;type&quot;:&quot;validate&quot;}"><span>Go</span></div>')
})

test('renders disabled buttons without actions', () => {
  const html = renderButton('btn x', { type: 'validate' }, 'Go', { disabled: true })
  assert.equal(html, '<div class="btn x is-disabled" role="button" aria-disabled="true">Go</div>')
  assert.doesNotMatch(html, /data-action=/)
})

test('keeps enabled and disabled output distinct', () => {
  const enabled = renderButton('btn', { type: 'validate' }, 'Go', { disabled: false })
  assert.doesNotMatch(enabled, /is-disabled|aria-disabled/)
  assert.match(enabled, /data-action=/)
})

test('PANEL_CSS defines custom button styles and no native button rules', () => {
  const tabRule = /\.tab\s*\{[^}]*\}/s.exec(PANEL_CSS)?.[0] ?? ''
  assert.match(tabRule, /flex:\s*1[^}]*text-align:\s*center[^}]*border-radius:\s*4px 4px 0 0[^}]*padding:\s*7px 4px 0[^}]*color:\s*#999[^}]*background:\s*transparent[^}]*cursor:\s*pointer/s)
  assert.doesNotMatch(tabRule, /border\s*:/)
  assert.match(PANEL_CSS, /select\s*\{[^}]*box-sizing:\s*border-box[^}]*color:\s*#eee[^}]*background:\s*#444[^}]*border:\s*1px solid #666[^}]*border-radius:\s*4px[^}]*appearance:\s*none[^}]*-webkit-appearance:\s*none[^}]*padding:\s*5px 7px/s)
  assert.match(PANEL_CSS, /\.btn\s*\{[^}]*box-sizing:\s*border-box[^}]*color:\s*#eee[^}]*background:\s*#444[^}]*border:\s*1px solid #666[^}]*border-radius:\s*4px[^}]*padding:\s*6px 12px[^}]*cursor:\s*pointer/s)
  assert.match(PANEL_CSS, /\.btn\.is-disabled\s*\{[^}]*color:\s*#777[^}]*background:\s*#333[^}]*border-color:\s*#444[^}]*cursor:\s*default/s)
  assert.match(PANEL_CSS, /\.issue-toggle\s*\{[^}]*display:\s*flex[^}]*gap:\s*7px[^}]*align-items:\s*baseline[^}]*cursor:\s*pointer/s)
  assert.doesNotMatch(PANEL_CSS, /button:focus|button:disabled|button,\s*select|box-shadow/)
})

test('PANEL_CSS defines folder tabs and margin-based action spacing', () => {
  const tabs = /\.tabs\s*\{[^}]*\}/s.exec(PANEL_CSS)?.[0] ?? ''
  const actions = /\.actions\s*\{[^}]*\}/s.exec(PANEL_CSS)?.[0] ?? ''
  assert.match(tabs, /display:\s*flex/)
  assert.match(tabs, /flex:\s*0 0 auto/)
  assert.match(tabs, /margin:\s*-2px 0 12px/)
  assert.doesNotMatch(tabs, /gap\s*:/)

  const activeTabRule = /\.tab\[data-active="true"\]\s*\{[^}]*\}/s.exec(PANEL_CSS)?.[0] ?? ''
  assert.match(activeTabRule, /color:\s*#fff[^}]*font-weight:\s*600[^}]*background:\s*#303030/s)
  assert.doesNotMatch(activeTabRule, /border\s*:/)
  assert.match(actions, /display:\s*flex/)
  assert.match(actions, /flex-wrap:\s*wrap/)
  assert.match(actions, /margin-top:\s*10px/)
  assert.doesNotMatch(actions, /gap\s*:/)
  assert.match(PANEL_CSS, /\.actions \.btn\s*\{\s*margin:\s*0 8px 8px 0;\s*\}/s)
})

test('PANEL_CSS defines stable tab labels and an active blue indicator', () => {
  const labelRule = /\.tab-label\s*\{[^}]*\}/s.exec(PANEL_CSS)?.[0] ?? ''
  const indicatorRule = /\.tab-indicator\s*\{[^}]*\}/s.exec(PANEL_CSS)?.[0] ?? ''
  const activeIndicatorRule = /\.tab\[data-active="true"\] \.tab-indicator\s*\{[^}]*\}/s.exec(PANEL_CSS)?.[0] ?? ''

  assert.match(labelRule, /padding-bottom:\s*6px/)
  assert.match(indicatorRule, /height:\s*3px[^}]*background:\s*transparent/s)
  assert.match(activeIndicatorRule, /background:\s*#1473e6/)
})

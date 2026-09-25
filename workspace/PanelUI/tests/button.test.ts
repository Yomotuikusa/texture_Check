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
  assert.match(PANEL_CSS, /\.tab\s*\{[^}]*text-align:\s*center[^}]*border-radius:\s*4px 4px 0 0[^}]*padding:\s*7px 4px[^}]*color:\s*#aaa[^}]*background:\s*#333[^}]*cursor:\s*pointer/s)
  assert.match(PANEL_CSS, /select\s*\{[^}]*box-sizing:\s*border-box[^}]*color:\s*#eee[^}]*background:\s*#444[^}]*border:\s*1px solid #666[^}]*border-radius:\s*4px[^}]*appearance:\s*none[^}]*-webkit-appearance:\s*none[^}]*padding:\s*5px 7px/s)
  assert.match(PANEL_CSS, /\.btn\s*\{[^}]*box-sizing:\s*border-box[^}]*color:\s*#eee[^}]*background:\s*#444[^}]*border:\s*1px solid #666[^}]*border-radius:\s*4px[^}]*padding:\s*5px 7px[^}]*cursor:\s*pointer/s)
  assert.match(PANEL_CSS, /\.btn\.is-disabled\s*\{[^}]*color:\s*#777[^}]*background:\s*#333[^}]*border-color:\s*#444[^}]*cursor:\s*default/s)
  assert.match(PANEL_CSS, /\.issue-toggle\s*\{[^}]*display:\s*flex[^}]*gap:\s*7px[^}]*align-items:\s*baseline[^}]*cursor:\s*pointer/s)
  assert.doesNotMatch(PANEL_CSS, /button:focus|button:disabled|button,\s*select|box-shadow/)
})

import { serializeAction, type PanelAction } from './actions.ts'
import { escapeAttr } from './escape.ts'

export interface ButtonOptions {
  /** true のとき data-action を出力せず、is-disabled クラスと aria-disabled="true" を付ける */
  disabled?: boolean
  /** 追加属性。先頭に半角空白を含む生の属性文字列(例: ' data-tab="check"')。呼び出し側でエスケープ済み */
  extraAttrs?: string
}

/** contentHtml は呼び出し側でエスケープ済みの HTML としてそのまま埋め込む */
export function renderButton(
  className: string,
  action: PanelAction,
  contentHtml: string,
  options?: ButtonOptions,
): string {
  const extraAttrs = options?.extraAttrs ?? ''
  const disabled = options?.disabled ?? false
  const classValue = disabled ? `${className} is-disabled` : className
  const classAttr = escapeAttr(classValue)
  if (disabled) {
    return `<div class="${classAttr}" role="button"${extraAttrs} aria-disabled="true">${contentHtml}</div>`
  }
  const actionAttr = escapeAttr(serializeAction(action))
  return `<div class="${classAttr}" role="button"${extraAttrs} data-action="${actionAttr}">${contentHtml}</div>`
}

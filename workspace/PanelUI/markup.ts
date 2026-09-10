import { serializeAction, type PanelAction } from './actions.ts'
import { escapeAttr } from './escape.ts'

/** `data-action="<escaped JSON>"` */
export function actionAttr(action: PanelAction): string {
  return `data-action="${escapeAttr(serializeAction(action))}"`
}

/** `tone-<escaped tone>` */
export function toneClass(tone: string): string {
  return `tone-${escapeAttr(tone)}`
}

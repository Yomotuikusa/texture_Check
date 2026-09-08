/** HTML text and attribute escaping for generated panel markup. */
export function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

/** Attribute values use the same escaping rules as HTML text nodes. */
export function escapeAttr(value: string): string {
  return escapeHtml(value)
}

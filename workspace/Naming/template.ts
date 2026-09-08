export class TemplateError extends Error {}

function parseTemplate(template: string): string[] {
  const tokens: string[] = []
  let position = 0

  while (position < template.length) {
    const current = template[position]
    if (current === '}') throw new TemplateError('Unmatched closing brace')
    if (current !== '{') {
      position += 1
      continue
    }

    const end = template.indexOf('}', position + 1)
    if (end === -1) throw new TemplateError('Unmatched opening brace')
    const token = template.slice(position + 1, end)
    if (token.includes('{')) throw new TemplateError('Nested opening brace')
    tokens.push(token)
    position = end + 1
  }

  return tokens
}

/** Expand every placeholder in a template using the supplied variables. */
export function expandTemplate(template: string, vars: Record<string, string>): string {
  const tokens = parseTemplate(template)
  let tokenIndex = 0
  return template.replace(/\{[^{}]*\}/g, (placeholder) => {
    const token = tokens[tokenIndex++]
    if (!Object.prototype.hasOwnProperty.call(vars, token)) {
      throw new TemplateError(`Undefined template variable: ${token}`)
    }
    return vars[token]
  })
}

/** Return unique placeholder names in their first-appearance order. */
export function templateTokens(template: string): string[] {
  const tokens = parseTemplate(template)
  return [...new Set(tokens)]
}

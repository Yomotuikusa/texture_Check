import type { Severity } from '../Validation/types.ts'
import type { BadgeVM, Tone } from './types.ts'

export function badgeFor(tone: Tone): BadgeVM {
  const symbol = tone === 'pass'
    ? '✓'
    : tone === 'warn'
      ? '⚠'
      : tone === 'error'
        ? '✕'
        : '●'
  return { symbol, tone }
}

export function toneForSeverity(severity: Severity): Tone {
  return severity === 'error' ? 'error' : severity === 'warning' ? 'warn' : 'info'
}

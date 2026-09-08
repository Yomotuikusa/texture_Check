import type { ChannelSource, PackingRecipe } from '../Profile/types.ts'
import type { PackingRowVM, PackingVM } from './types.ts'

export function destinationLine(
  rootLabel: string | null,
  relativeDir: string,
): string {
  if (rootLabel === null) return '書き出し先ルートが未選択です'
  return relativeDir === '' ? rootLabel : `${rootLabel}/${relativeDir}`
}

export function channelDescription(source: ChannelSource | null): string {
  if (source === null) return 'なし(255)'
  if (source.kind === 'constant') return `定数 ${source.value}`
  const extract = source.extract === 'luminance' ? '輝度' : 'R'
  return `${source.map}(${extract})${source.invert ? '反転' : ''}`
}

export function packingRows(recipe: PackingRecipe): PackingRowVM[] {
  return (['r', 'g', 'b', 'a'] as const).map((key) => ({
    channel: key.toUpperCase() as PackingRowVM['channel'],
    description: channelDescription(recipe[key]),
  }))
}

export function packingViews(recipes: PackingRecipe[]): PackingVM[] {
  return recipes.map((recipe) => ({
    outputKey: recipe.outputKey,
    rows: packingRows(recipe),
  }))
}

export function packingSummaryLines(recipes: PackingRecipe[]): string[] {
  return recipes.map((recipe) => {
    const rows = packingRows(recipe)
    return `${recipe.outputKey}: ${rows.map((row) => `${row.channel}=${row.description}`).join(' / ')}`
  })
}

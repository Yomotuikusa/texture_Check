import { extractPlane } from '../Packing/extract.ts'
import { packChannels } from '../Packing/pack.ts'
import { toRgba } from '../Packing/convert.ts'
import type { MapKind, ChannelSource } from '../Profile/types.ts'
import type { ExportItem, ExportPlan } from '../ExportPlan/types.ts'
import type { Plane } from '../Packing/types.ts'
import type { PhotoshopPort } from './port.ts'

export interface ExportOutcome {
  relativePath: string
  ok: boolean
  error?: string
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

function recipeMaps(item: Extract<ExportItem['source'], { kind: 'packed' }>): MapKind[] {
  const sources: (ChannelSource | null)[] = [item.recipe.r, item.recipe.g, item.recipe.b, item.recipe.a]
  const maps: MapKind[] = []
  for (const source of sources) {
    if (source?.kind === 'map' && !maps.includes(source.map)) maps.push(source.map)
  }
  return maps
}

async function exportMap(port: PhotoshopPort, item: ExportItem): Promise<Uint8Array> {
  if (item.source.kind !== 'map') throw new Error('Export item source is not a map')
  const source = await port.readGroupPixels(item.source.groupId, {
    width: item.width,
    height: item.height,
  })
  const image = toRgba(source)
  const bytes = await port.encodeImage(image, {
    format: item.format,
    quality: item.jpegQuality,
    embedProfile: item.embedProfile,
  })
  await port.writeFile(item.relativePath, bytes)
  return bytes
}

async function exportPacked(port: PhotoshopPort, item: ExportItem): Promise<Uint8Array> {
  if (item.source.kind !== 'packed') throw new Error('Export item source is not packed')
  const planes: Partial<Record<MapKind, Plane>> = {}
  for (const map of recipeMaps(item.source)) {
    const groupId = item.source.groupIds[map]
    if (groupId === undefined) continue
    const source = await port.readGroupPixels(groupId, { width: item.width, height: item.height })
    const channel = [item.source.recipe.r, item.source.recipe.g, item.source.recipe.b, item.source.recipe.a]
      .find((candidate) => candidate?.kind === 'map' && candidate.map === map)
    if (channel?.kind !== 'map') throw new Error(`No channel recipe for ${map}`)
    planes[map] = extractPlane(source, channel.extract, false)
  }
  const result = packChannels(item.source.recipe, planes, { width: item.width, height: item.height })
  if (!result.ok) throw new Error(result.errors.join('; '))
  const bytes = await port.encodeImage(result.image, {
    format: item.format,
    quality: item.jpegQuality,
    embedProfile: item.embedProfile,
  })
  await port.writeFile(item.relativePath, bytes)
  return bytes
}

/** 計画順に出力し、個別の失敗で後続項目を止めない。 */
export async function runExport(
  port: PhotoshopPort,
  plan: ExportPlan,
  onProgress?: (done: number, total: number, label: string) => void,
): Promise<ExportOutcome[]> {
  if (plan.blocked) return []
  const outcomes: ExportOutcome[] = []
  const total = plan.items.length
  for (let index = 0; index < total; index += 1) {
    const item = plan.items[index]
    try {
      if (item.source.kind === 'map') await exportMap(port, item)
      else await exportPacked(port, item)
      outcomes.push({ relativePath: item.relativePath, ok: true })
    } catch (error) {
      outcomes.push({ relativePath: item.relativePath, ok: false, error: errorMessage(error) })
    } finally {
      onProgress?.(index + 1, total, item.fileName)
    }
  }
  return outcomes
}

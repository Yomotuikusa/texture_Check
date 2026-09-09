import { expandTemplate, TemplateError } from '../Naming/template.ts'
import type { ChannelSource, MapKind, PackingRecipe, Profile } from '../Profile/types.ts'
import type { TextureSet, DocumentSnapshot } from '../AssetModel/types.ts'
import type { ValidationResult } from '../Validation/types.ts'
import type {
  ExportItem,
  ExportOverrides,
  ExportPlan,
  ExportStatus,
  ExcludedItem,
  ExistingFileInfo,
} from './types.ts'
import { resolveExportSize } from './size.ts'

export interface BuildPlanInput {
  snapshot: DocumentSnapshot
  textureSet: TextureSet
  profile: Profile
  validation: ValidationResult
  overrides: ExportOverrides
  /** rootRelativeDir 内に既に存在するファイル */
  existing: ExistingFileInfo[]
}

function statusFor(
  fileName: string,
  snapshot: DocumentSnapshot,
  existing: ExistingFileInfo[],
): ExportStatus {
  const match = existing.find((file) => file.fileName === fileName)
  if (match === undefined) return 'new'
  if (snapshot.fileModifiedMs === null) return 'overwriteUnknown'
  return match.mtimeMs < snapshot.fileModifiedMs ? 'overwriteOlder' : 'overwriteNewer'
}

function mapSources(recipe: PackingRecipe): MapKind[] {
  const sources: ChannelSource[] = [recipe.r, recipe.g, recipe.b]
  if (recipe.a !== null) sources.push(recipe.a)
  const maps: MapKind[] = []
  for (const source of sources) {
    if (source.kind === 'map' && !maps.includes(source.map)) maps.push(source.map)
  }
  return maps
}

function sourceForOutput(
  output: Profile['outputs'][number],
  textureSet: TextureSet,
  profile: Profile,
): { source: ExportItem['source']; substituted: MapKind[] } | { excluded: string } {
  if (output.source.kind === 'map') {
    const group = textureSet.resolved[output.source.map]
    if (group === undefined) {
      return { excluded: `Missing resolved map: ${output.source.map}` }
    }
    return {
      source: { kind: 'map', map: output.source.map, groupId: group.id },
      substituted: [],
    }
  }

  const recipe = profile.packing[output.source.recipeIndex]
  const maps = mapSources(recipe)
  const groupIds: Partial<Record<MapKind, number>> = {}
  const substituted: MapKind[] = []
  for (const map of maps) {
    const group = textureSet.resolved[map]
    if (group === undefined) substituted.push(map)
    else groupIds[map] = group.id
  }
  if (maps.length > 0 && substituted.length === maps.length) {
    return { excluded: `No resolved maps for packed output: ${maps.join(', ')}` }
  }
  return {
    source: { kind: 'packed', recipe, groupIds },
    substituted,
  }
}

function fileNameFor(outputKey: string, profile: Profile, assetName: string): string {
  const extension = profile.export.format === 'png' ? '.png' : '.jpg'
  return `${expandTemplate(profile.naming.textureNames[outputKey], { Asset: assetName })}${extension}`
}

function excludedFor(outputKey: string, reason: string): ExcludedItem {
  return { outputKey, reason }
}

export function buildExportPlan(input: BuildPlanInput): ExportPlan {
  const { snapshot, textureSet, profile, validation, overrides, existing } = input
  const assetName = overrides.assetName ?? textureSet.assetName
  const rootRelativeDir = profile.export.relativePath
  const size = resolveExportSize(snapshot, profile, overrides)
  const items: ExportItem[] = []
  const excluded: ExcludedItem[] = []

  for (const output of profile.outputs) {
    let fileName: string
    try {
      fileName = fileNameFor(output.outputKey, profile, assetName)
    } catch (error) {
      if (!(error instanceof TemplateError)) throw error
      excluded.push(excludedFor(
        output.outputKey,
        `Template expansion failed: ${error.message}`,
      ))
      continue
    }

    const result = sourceForOutput(output, textureSet, profile)
    if ('excluded' in result) {
      excluded.push(excludedFor(output.outputKey, result.excluded))
      continue
    }

    const relativePath = rootRelativeDir === ''
      ? fileName
      : `${rootRelativeDir}/${fileName}`
    const status = statusFor(fileName, snapshot, existing)
    if (profile.export.overwritePolicy === 'skip' && status !== 'new') {
      excluded.push(excludedFor(
        output.outputKey,
        `Existing file skipped: ${fileName}`,
      ))
      continue
    }
    const colorSpace = profile.export.colorSpace[output.outputKey]
    items.push({
      outputKey: output.outputKey,
      fileName,
      relativePath,
      width: size.width,
      height: size.height,
      source: result.source,
      colorSpace,
      embedProfile: colorSpace === 'sRGB',
      resizedFrom: size.resizedFrom,
      status,
      substituted: result.substituted,
      format: profile.export.format,
      jpegQuality: profile.export.jpegQuality,
    })
  }

  return {
    assetName,
    rootRelativeDir,
    items,
    excluded,
    blocked: !validation.canExport,
  }
}

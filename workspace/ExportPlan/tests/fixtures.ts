import { getBuiltinProfile } from '../../Profile/index.ts'
import type { DocumentSnapshot, LayerGroupInfo, TextureSet } from '../../AssetModel/index.ts'
import type { Profile } from '../../Profile/types.ts'
import type { ValidationResult } from '../../Validation/types.ts'

export function group(
  name: string,
  id = 1,
  bounds: LayerGroupInfo['bounds'] = { left: 0, top: 0, right: 2048, bottom: 2048 },
): LayerGroupInfo {
  return { id, name, visible: true, bounds }
}

export function snapshot(
  overrides: Partial<DocumentSnapshot> = {},
): DocumentSnapshot {
  return {
    documentId: 7,
    fileName: 'Rock_Cliff_A.psd',
    filePath: '/textures/Rock_Cliff_A.psd',
    title: 'Rock_Cliff_A',
    fileModifiedMs: null,
    width: 2048,
    height: 2048,
    bitsPerChannel: 8,
    colorMode: 'RGB',
    alphaChannelNames: [],
    topLevelGroups: [],
    ...overrides,
  }
}

export function textureSet(
  overrides: Partial<TextureSet> = {},
): TextureSet {
  return {
    assetName: 'Rock_Cliff_A',
    resolved: {},
    unmatched: [],
    duplicates: [],
    ...overrides,
  }
}

export function profile(overrides: Partial<Profile> = {}): Profile {
  return { ...getBuiltinProfile('UE5_Default')!, ...overrides }
}

export function validation(canExport = true): ValidationResult {
  return { issues: [], errorCount: 0, warningCount: 0, infoCount: 0, canExport }
}

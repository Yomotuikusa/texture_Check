import { getBuiltinProfile } from '../../Profile/index.ts'
import type { DocumentSnapshot, LayerGroupInfo, TextureSet } from '../../AssetModel/index.ts'
import type { ExportItem, ExportPlan } from '../../ExportPlan/index.ts'
import type { Profile } from '../../Profile/types.ts'
import type { AppState } from '../types.ts'

export function group(name: string, id = 1): LayerGroupInfo {
  return { id, name, visible: true, bounds: { left: 0, top: 0, right: 2048, bottom: 2048 } }
}

export function snapshot(overrides: Partial<DocumentSnapshot> = {}): DocumentSnapshot {
  return {
    documentId: 7,
    fileName: 'Rock.psd',
    filePath: '/textures/Rock.psd',
    title: 'Rock',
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

export function textureSet(overrides: Partial<TextureSet> = {}): TextureSet {
  return { assetName: 'Rock_Asset', resolved: {}, unmatched: [], duplicates: [], ...overrides }
}

export function profile(overrides: Partial<Profile> = {}): Profile {
  return { ...getBuiltinProfile('UE5_Default')!, ...overrides }
}

export function item(overrides: Partial<ExportItem> = {}): ExportItem {
  return {
    outputKey: 'BaseColor',
    fileName: 'Rock_BC.png',
    relativePath: 'Textures/Rock_BC.png',
    width: 2048,
    height: 2048,
    source: { kind: 'map', map: 'BaseColor', groupId: 1 },
    colorSpace: 'sRGB',
    embedProfile: true,
    resizedFrom: null,
    status: 'new',
    substituted: [],
    ...overrides,
  }
}

export function plan(overrides: Partial<ExportPlan> = {}): ExportPlan {
  return {
    assetName: 'Rock_Asset',
    rootRelativeDir: 'Textures',
    items: [item()],
    excluded: [],
    blocked: false,
    ...overrides,
  }
}

export function state(overrides: Partial<AppState> = {}): AppState {
  return {
    activeTab: 'check',
    profile: profile(),
    availableProfiles: [
      { id: 'UE5_Default', displayName: 'UE5 Default', builtin: true },
      { id: 'Unity_URP', displayName: 'Unity URP', builtin: true },
    ],
    snapshot: snapshot(),
    textureSet: textureSet(),
    validation: null,
    plan: null,
    overrides: { size: null, assetName: null },
    expandedIssueIds: [],
    exportRootLabel: null,
    busy: null,
    lastExport: null,
    draft: null,
    draftOriginalId: null,
    draftErrors: [],
    ...overrides,
  }
}

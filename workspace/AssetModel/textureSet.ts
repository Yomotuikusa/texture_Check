import { normalizeMapName } from '../Profile/normalize.ts'
import type { MapKind, Profile } from '../Profile/types.ts'
import { deriveAssetName } from './assetName.ts'
import type { DocumentSnapshot, LayerGroupInfo, TextureSet } from './types.ts'

/** グループの bounds がドキュメント全体を覆うかを判定する。 */
export function coversDocument(
  group: LayerGroupInfo,
  snapshot: DocumentSnapshot,
): boolean {
  return group.bounds.left <= 0
    && group.bounds.top <= 0
    && group.bounds.right >= snapshot.width
    && group.bounds.bottom >= snapshot.height
}

/** 正規化したグループ名を Profile のエイリアス表で Texture Set に解決する。 */
export function resolveTextureSet(
  snapshot: DocumentSnapshot,
  profile: Profile,
): TextureSet {
  const groupsByKind = new Map<MapKind, LayerGroupInfo[]>()
  const unmatched: LayerGroupInfo[] = []

  for (const group of snapshot.topLevelGroups) {
    const key = normalizeMapName(group.name)
    const kind = Object.hasOwn(profile.mapAliases, key)
      ? profile.mapAliases[key]
      : undefined
    if (kind === undefined) {
      unmatched.push(group)
      continue
    }
    const groups = groupsByKind.get(kind)
    if (groups === undefined) groupsByKind.set(kind, [group])
    else groups.push(group)
  }

  const resolved: Partial<Record<MapKind, LayerGroupInfo>> = {}
  const duplicates = [] as TextureSet['duplicates']
  for (const [kind, groups] of groupsByKind) {
    if (groups.length === 1) resolved[kind] = groups[0]
    else duplicates.push({ kind, groups })
  }

  return {
    assetName: deriveAssetName(snapshot),
    resolved,
    unmatched,
    duplicates,
  }
}

import type { DocumentSnapshot } from '../AssetModel/types.ts'
import type { Profile } from '../Profile/types.ts'
import type { ExportOverrides } from './types.ts'

/** 書き出しサイズを決める。Profile の maxSize で各辺を独立にクランプする。 */
export function resolveExportSize(
  snapshot: DocumentSnapshot,
  profile: Profile,
  overrides: ExportOverrides,
): { width: number; height: number; resizedFrom: { width: number; height: number } | null } {
  const requested = overrides.size ?? {
    width: Math.min(snapshot.width, profile.maxSize),
    height: Math.min(snapshot.height, profile.maxSize),
  }
  const resized = requested.width !== snapshot.width || requested.height !== snapshot.height
  return {
    width: requested.width,
    height: requested.height,
    resizedFrom: resized ? { width: snapshot.width, height: snapshot.height } : null,
  }
}

import type { PhotoshopPort } from '../PhotoshopPort/index.ts'
import { encodeRgbaPng } from './png.ts'
import {
  createLayerGroup,
  deleteAlphaChannel,
  flipGreenChannel,
  getDocumentSnapshot,
  readGroupPixels,
  renameLayerGroup,
} from './uxpDocument.ts'
import type { ExportRoot } from './uxpStorage.ts'
import { listExisting, writeFile } from './uxpFiles.ts'

/** UXP 実装を PhotoshopPort の契約へ束ねる。判断や変換は各担当へ委譲する。 */
export function createUxpPort(getRoot: () => ExportRoot | null): PhotoshopPort {
  return {
    getDocumentSnapshot,
    readGroupPixels,
    encodePng: async (image, opts) => encodeRgbaPng(image, opts.embedProfile),
    listExisting: (relativeDir) => listExisting(getRoot(), relativeDir),
    writeFile: (relativePath, bytes) => writeFile(getRoot(), relativePath, bytes),
    renameLayerGroup,
    deleteAlphaChannel,
    flipGreenChannel,
    createLayerGroup,
  }
}

import type { ColorMode, DocumentSnapshot, LayerGroupInfo } from '../AssetModel/types.ts'
import type { SourceImage } from '../Packing/types.ts'
import { pixelData, toSourceImage } from './uxpPixels.ts'

declare function require(moduleName: string): any

function documentOrNull(): any | null {
  const { app } = require('photoshop')
  return app.activeDocument ?? null
}

function groupKind(layer: any, constants: any): boolean {
  const groupConstant = constants?.LayerKind?.GROUP
  return layer.kind === 'group' || layer.kind === 'GROUP' || layer.kind === groupConstant
}

function topLevelGroups(document: any, constants: any): any[] {
  return (document.layers ?? []).filter((layer: any) => groupKind(layer, constants))
}

function groupInfo(layer: any): LayerGroupInfo {
  return {
    id: layer.id,
    name: layer.name,
    visible: layer.visible !== false,
    bounds: {
      left: Number(layer.bounds?.left ?? 0),
      top: Number(layer.bounds?.top ?? 0),
      right: Number(layer.bounds?.right ?? 0),
      bottom: Number(layer.bounds?.bottom ?? 0),
    },
  }
}

function nativePathToFileUrl(nativePath: unknown): string | null {
  if (typeof nativePath !== 'string' || nativePath.length === 0) return null
  const normalized = nativePath.replaceAll('\\', '/')
  const encodePart = (part: string, decodeFirst: boolean): string => {
    if (!decodeFirst) return encodeURIComponent(part)
    try {
      return encodeURIComponent(decodeURIComponent(part))
    } catch {
      return encodeURIComponent(part)
    }
  }
  const fileUrl = normalized.startsWith('file:')
  const pathValue = fileUrl ? normalized.slice(5) : normalized
  const urlPath = pathValue.startsWith('//') ? pathValue.slice(2) : pathValue
  const urlParts = urlPath.split('/')
  if (fileUrl || normalized.startsWith('//')) {
    const host = urlParts.shift() ?? ''
    const parts = urlParts.map((part) => encodePart(part, fileUrl)).join('/')
    return `file://${encodePart(host, fileUrl)}/${parts}`
  }
  const parts = normalized.split('/')
  if (/^[A-Za-z]:$/.test(parts[0])) {
    const drive = parts.shift()!
    return `file:///${drive}/${parts.map((part) => encodePart(part, false)).join('/')}`
  }
  const path = normalized.startsWith('/') ? normalized.slice(1) : normalized
  return `file:///${path.split('/').map((part) => encodePart(part, false)).join('/')}`
}

async function modifiedTime(document: any): Promise<number | null> {
  const url = nativePathToFileUrl(document.path)
  if (url === null) return null
  try {
    const { storage } = require('uxp')
    const entry = await storage.localFileSystem.getEntryWithUrl(url)
    const metadata = await entry.getMetadata()
    return metadata.dateModified.getTime()
  } catch {
    return null
  }
}

function componentChannel(channel: any, constants: any): boolean {
  const values = [channel.kind, channel.type]
  const componentValues = [
    'component', 'COMPONENT',
    constants?.ChannelKind?.COMPONENT,
    constants?.ChannelType?.COMPONENT,
  ]
  return values.some((value) => componentValues.includes(value))
}

function findLayer(document: any, groupId: number): any | null {
  const visit = (layers: any[]): any | null => {
    for (const layer of layers) {
      if (layer.id === groupId) return layer
      const found = Array.isArray(layer.layers) ? visit(layer.layers) : null
      if (found !== null) return found
    }
    return null
  }
  return visit(document.layers ?? [])
}

async function modal<T>(commandName: string, operation: () => Promise<T>): Promise<T> {
  const { core } = require('photoshop')
  return await core.executeAsModal(operation, { commandName })
}

function enumName(value: unknown, constants: Record<string, unknown> | undefined): string {
  const entry = constants === undefined
    ? undefined
    : Object.entries(constants).find(([, candidate]) => candidate === value)
  return entry === undefined ? String(value) : entry[0]
}

/** Photoshop の DocumentMode enum 値を AssetModel のカラーモードへ変換する。 */
export function mapColorMode(
  mode: unknown,
  documentModeConstants: Record<string, unknown> | undefined,
): ColorMode {
  const target = enumName(mode, documentModeConstants)
  const name = target.toLowerCase()
  const matches: Array<[string, ColorMode]> = [
    ['rgb', 'RGB'], ['cmyk', 'CMYK'], ['lab', 'Lab'], ['gray', 'Grayscale'],
    ['indexed', 'Indexed'], ['bitmap', 'Bitmap'], ['duotone', 'Duotone'],
    ['multi', 'Multichannel'],
  ]
  return matches.find(([part]) => name.includes(part))?.[1] ?? (target as ColorMode)
}

/** Photoshop の BitsPerChannelType enum 値を AssetModel のビット深度へ変換する。 */
export function mapBitsPerChannel(
  bits: unknown,
  bitsPerChannelConstants: Record<string, unknown> | undefined,
): 8 | 16 | 32 {
  const numeric = Number(bits)
  if (numeric === 8 || numeric === 16 || numeric === 32) return numeric
  const name = enumName(bits, bitsPerChannelConstants).toLowerCase()
  if (name.includes('sixteen') || name.includes('16')) return 16
  if (name.includes('thirtytwo') || name.includes('32')) return 32
  if (name.includes('one')) return 8
  return 8
}

/** 開いているドキュメントの、検証に必要な情報を読む。 */
export async function getDocumentSnapshot(): Promise<DocumentSnapshot | null> {
  const { constants } = require('photoshop')
  const document = documentOrNull()
  if (document === null) return null
  const filePath = typeof document.path === 'string' && document.path.length > 0
    ? document.path
    : null
  const fileName = filePath === null ? null : String(document.name ?? '') || null
  const channels = (document.channels ?? []).filter((channel: any) => !componentChannel(channel, constants))
  return {
    documentId: document.id,
    fileName,
    filePath,
    title: String(document.name ?? document.title ?? ''),
    fileModifiedMs: await modifiedTime(document),
    width: Number(document.width),
    height: Number(document.height),
    bitsPerChannel: mapBitsPerChannel(document.bitsPerChannel, constants?.BitsPerChannelType),
    colorMode: mapColorMode(document.mode ?? document.colorMode, constants?.DocumentMode),
    alphaChannelNames: channels.map((channel: any) => String(channel.name)),
    topLevelGroups: topLevelGroups(document, constants).map(groupInfo),
  }
}

/**
 * 最上位レイヤーのうち groupId だけを可視にして operation を実行し、
 * 元の可視状態へ必ず戻す。可視状態の切り替えは既定では履歴に残らない。
 */
async function withOnlyGroupVisible<T>(
  document: any,
  groupId: number,
  operation: () => Promise<T>,
): Promise<T> {
  const layers: any[] = document.layers ?? []
  const saved = layers.map((layer) => ({ layer, visible: layer.visible }))
  try {
    for (const layer of layers) layer.visible = layer.id === groupId
    return await operation()
  } finally {
    for (const entry of saved) entry.layer.visible = entry.visible
  }
}

/**
 * グループを targetSize で合成して読み、必ず PhotoshopImageData を解放する。
 *
 * `imaging.getPixels` は modal スコープ内でしか呼べないため全体を modal で包む。
 * また `layerID` にグループレイヤーを渡すと `Unsupported layer type` で失敗するので、
 * 対象グループだけを可視にしたうえで `layerID` なし(ドキュメント合成)で読む。
 * 合成はキャンバス全体なので、グループの bounds に関係なく targetSize が得られる。
 */
export async function readGroupPixels(
  groupId: number,
  targetSize: { width: number; height: number },
): Promise<SourceImage> {
  return await modal('Read texture layer group', async () => {
    const { imaging, constants } = require('photoshop')
    const document = documentOrNull()
    if (document === null) throw new Error('No Photoshop document is open')
    const layer = (document.layers ?? []).find((candidate: any) => candidate.id === groupId) ?? null
    if (layer === null || !groupKind(layer, constants)) throw new Error(`Layer group not found: ${groupId}`)
    const result = await withOnlyGroupVisible(document, groupId, () => imaging.getPixels({
      documentID: document.id,
      targetSize,
      applyAlpha: false,
    }))
    const data = pixelData(result)
    try {
      return await toSourceImage(data, targetSize)
    } finally {
      data.dispose?.()
    }
  })
}

/** レイヤー名の変更はドキュメント操作なので modal 内で行う。 */
export async function renameLayerGroup(groupId: number, to: string): Promise<void> {
  await modal('Rename texture layer group', async () => {
    const { constants } = require('photoshop')
    const document = documentOrNull()
    if (document === null) throw new Error('No Photoshop document is open')
    const layer = findLayer(document, groupId)
    if (layer === null || !groupKind(layer, constants)) throw new Error(`Layer group not found: ${groupId}`)
    layer.name = to
  })
}

/** 指定名の空レイヤーグループを最上位に作成する。 */
export async function createLayerGroup(name: string): Promise<void> {
  await modal('Create texture layer group', async () => {
    const document = documentOrNull()
    if (document === null) throw new Error('No Photoshop document is open')
    await document.createLayerGroup({ name })
  })
}

/** 指定名の追加チャンネルを削除する。 */
export async function deleteAlphaChannel(channelName: string): Promise<void> {
  await modal('Delete alpha channel', async () => {
    const document = documentOrNull()
    if (document === null) throw new Error('No Photoshop document is open')
    const channel = (document.channels ?? []).find((candidate: any) => candidate.name === channelName)
    if (channel === undefined) throw new Error(`Alpha channel not found: ${channelName}`)
    await channel.remove()
  })
}

/** グループ画像の緑チャンネルを反転して元の位置へ書き戻す。 */
export async function flipGreenChannel(groupId: number): Promise<void> {
  await modal('Flip green channel', async () => {
    const { imaging, constants } = require('photoshop')
    const document = documentOrNull()
    if (document === null) throw new Error('No Photoshop document is open')
    const layer = findLayer(document, groupId)
    if (layer === null || !groupKind(layer, constants)) throw new Error(`Layer group not found: ${groupId}`)
    let output: any = null
    const result = await imaging.getPixels({
      documentID: document.id,
      layerID: layer.id,
      applyAlpha: false,
    })
    const data = pixelData(result)
    try {
      const image = await toSourceImage(data)
      if (image.components !== 3 && image.components !== 4) return
      for (let offset = 1; offset < image.data.length; offset += image.components) {
        image.data[offset] = 255 - image.data[offset]
      }
      output = await imaging.createImageDataFromBuffer(image.data.buffer as ArrayBuffer, {
        width: image.width,
        height: image.height,
        components: image.components,
        chunky: true,
        colorSpace: data.colorSpace,
      })
      await imaging.putPixels({
        documentID: document.id,
        layerID: layer.id,
        imageData: output,
        targetBounds: (result as any).sourceBounds ?? {
          left: 0,
          top: 0,
          right: image.width,
          bottom: image.height,
        },
      })
    } finally {
      output?.dispose?.()
      data.dispose?.()
    }
  })
}

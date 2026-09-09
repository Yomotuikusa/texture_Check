import type { DocumentSnapshot } from '../AssetModel/types.ts'
import type { ExistingFileInfo } from '../ExportPlan/types.ts'
import type { RgbaImage, SourceImage } from '../Packing/types.ts'
import type { EncodeOptions, PhotoshopPort } from './port.ts'

export interface FakeConfig {
  snapshot?: DocumentSnapshot | null
  pixels?: Record<number, SourceImage>
  existing?: Record<string, ExistingFileInfo[]>
  failOn?: string[]
}

export class FakePhotoshop implements PhotoshopPort {
  readonly calls: { method: string; args: unknown[] }[] = []
  readonly written = new Map<string, Uint8Array>()
  readonly mutations: { method: string; args: unknown[] }[] = []

  private readonly config: FakeConfig

  constructor(config: FakeConfig = {}) {
    this.config = config
  }

  private call(method: string, args: unknown[]): void {
    this.calls.push({ method, args })
    if (this.config.failOn?.includes(method)) {
      throw new Error(`FakePhotoshop configured to fail on ${method}`)
    }
  }

  async getDocumentSnapshot(): Promise<DocumentSnapshot | null> {
    this.call('getDocumentSnapshot', [])
    return this.config.snapshot ?? null
  }

  async readGroupPixels(
    groupId: number,
    targetSize: { width: number; height: number },
  ): Promise<SourceImage> {
    this.call('readGroupPixels', [groupId, targetSize])
    const image = this.config.pixels?.[groupId]
    if (image === undefined) throw new Error(`No fake pixels for group ${groupId}`)
    return image
  }

  async encodeImage(image: RgbaImage, opts: EncodeOptions): Promise<Uint8Array> {
    this.call('encodeImage', [image, opts])
    let hash = 2166136261
    const values = [
      image.width,
      image.height,
      opts.embedProfile ? 1 : 0,
      opts.quality,
      opts.format === 'jpeg' ? 1 : 0,
    ]
    for (const value of values) {
      hash ^= value
      hash = Math.imul(hash, 16777619)
    }
    for (const value of image.data) {
      hash ^= value
      hash = Math.imul(hash, 16777619)
    }
    return new Uint8Array([
      ...(opts.format === 'jpeg' ? [0x46, 0x4a, 0x50, 0x47] : [0x46, 0x50, 0x4e, 0x47]),
      hash >>> 24, (hash >>> 16) & 255, (hash >>> 8) & 255, hash & 255,
    ])
  }

  async listExisting(relativeDir: string): Promise<ExistingFileInfo[]> {
    this.call('listExisting', [relativeDir])
    return [...(this.config.existing?.[relativeDir] ?? [])]
  }

  async writeFile(relativePath: string, bytes: Uint8Array): Promise<void> {
    this.call('writeFile', [relativePath, bytes])
    this.written.set(relativePath, new Uint8Array(bytes))
  }

  async renameLayerGroup(groupId: number, to: string): Promise<void> {
    this.call('renameLayerGroup', [groupId, to])
    this.mutations.push({ method: 'renameLayerGroup', args: [groupId, to] })
  }

  async createLayerGroup(name: string): Promise<void> {
    this.call('createLayerGroup', [name])
    this.mutations.push({ method: 'createLayerGroup', args: [name] })
  }

  async deleteAlphaChannel(channelName: string): Promise<void> {
    this.call('deleteAlphaChannel', [channelName])
    this.mutations.push({ method: 'deleteAlphaChannel', args: [channelName] })
  }

  async flipGreenChannel(groupId: number): Promise<void> {
    this.call('flipGreenChannel', [groupId])
    this.mutations.push({ method: 'flipGreenChannel', args: [groupId] })
  }
}

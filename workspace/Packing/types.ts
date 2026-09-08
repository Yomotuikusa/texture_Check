/** 1チャンネルの平面データ。data.length === width * height */
export interface Plane {
  width: number
  height: number
  data: Uint8Array
}

/** 4チャンネル interleave。data.length === width * height * 4 */
export interface RgbaImage {
  width: number
  height: number
  data: Uint8Array
}

/** Photoshop から読んだ生画像。 */
export interface SourceImage {
  width: number
  height: number
  components: 1 | 3 | 4
  data: Uint8Array
}

import assert from 'node:assert/strict'
import test from 'node:test'
import { mapBitsPerChannel, mapColorMode } from '../uxpDocument.ts'

test('mapColorMode maps stringified Photoshop document modes', () => {
  const cases: Array<[unknown, string]> = [
    ['RGBColorMode', 'RGB'],
    ['CMYKColorMode', 'CMYK'],
    ['rgbcolormode', 'RGB'],
    ['GrayscaleMode', 'Grayscale'],
    ['IndexedColorMode', 'Indexed'],
    ['Bitmap', 'Bitmap'],
    ['DuotoneMode', 'Duotone'],
    ['MultiChannelMode', 'Multichannel'],
    ['Unknown', 'Unknown'],
  ]
  for (const [mode, expected] of cases) assert.equal(mapColorMode(mode, undefined), expected)
})

test('mapColorMode resolves numeric enum values through constants', () => {
  assert.equal(mapColorMode(1, { RGBColorMode: 1, CMYKColorMode: 2 }), 'RGB')
})

test('mapBitsPerChannel maps numeric and stringified values', () => {
  const cases: Array<[unknown, 8 | 16 | 32]> = [
    [8, 8], [16, 16], ['Eight', 8], ['Sixteen', 16], ['ThirtyTwo', 32], ['One', 8],
    [undefined, 8],
  ]
  for (const [bits, expected] of cases) assert.equal(mapBitsPerChannel(bits, undefined), expected)
})

test('mapBitsPerChannel resolves numeric enum values through constants', () => {
  assert.equal(mapBitsPerChannel(2, { Sixteen: 2, ThirtyTwo: 4 }), 16)
})

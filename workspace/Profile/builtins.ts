import { DEFAULT_MAP_ALIASES } from './aliases.ts'
import type { Profile } from './types.ts'

function createProfile(variant: 'UE5_Default' | 'Unity_URP'): Profile {
  const unity = variant === 'Unity_URP'
  const packing: Profile['packing'][number] = unity ? {
    outputKey: 'MaskMap',
    r: { kind: 'map', map: 'Metallic', extract: 'luminance', invert: false, fallback: 0 },
    g: { kind: 'map', map: 'AO', extract: 'luminance', invert: false, fallback: 255 },
    b: { kind: 'constant', value: 0 },
    a: { kind: 'map', map: 'Roughness', extract: 'luminance', invert: true, fallback: 128 },
  } : {
    outputKey: 'ORM',
    r: { kind: 'map', map: 'AO', extract: 'luminance', invert: false, fallback: 255 },
    g: { kind: 'map', map: 'Roughness', extract: 'luminance', invert: false, fallback: 128 },
    b: { kind: 'map', map: 'Metallic', extract: 'luminance', invert: false, fallback: 0 },
    a: null,
  }
  return {
    id: variant,
    displayName: unity ? 'Unity URP' : 'UE5 Default',
    maxSize: 2048,
    minSize: 64,
    allowedSizes: null,
    requirePowerOfTwo: true,
    powerOfTwoRounding: 'down',
    requireSquare: false,
    bitsPerChannel: 8,
    requiredMaps: ['BaseColor', 'Normal', 'Roughness', 'Metallic', 'AO'],
    optionalMaps: ['Emissive', 'Opacity'],
    mapAliases: { ...DEFAULT_MAP_ALIASES },
    normalFormat: unity ? 'OpenGL' : 'DirectX',
    alphaPolicy: unity
      ? { BaseColor: 'forbidden', Normal: 'forbidden', MaskMap: 'required' }
      : { BaseColor: 'forbidden', Normal: 'forbidden', ORM: 'forbidden' },
    naming: {
      assetPattern: '{Category}_{Name}_{Variant}',
      textureNames: unity
        ? { BaseColor: '{Asset}_BaseMap', Normal: '{Asset}_Normal', MaskMap: '{Asset}_Mask' }
        : { BaseColor: '{Asset}_BC', Normal: '{Asset}_N', ORM: '{Asset}_ORM' },
    },
    export: {
      format: 'png',
      jpegQuality: 90,
      relativePath: 'Textures',
      colorSpace: { BaseColor: 'sRGB', Normal: 'linear', [unity ? 'MaskMap' : 'ORM']: 'linear' },
      overwritePolicy: 'overwrite',
    },
    packing: [packing],
    outputs: unity
      ? [
        { outputKey: 'BaseColor', source: { kind: 'map', map: 'BaseColor' } },
        { outputKey: 'Normal', source: { kind: 'map', map: 'Normal' } },
        { outputKey: 'MaskMap', source: { kind: 'packed', recipeIndex: 0 } },
      ]
      : [
        { outputKey: 'BaseColor', source: { kind: 'map', map: 'BaseColor' } },
        { outputKey: 'Normal', source: { kind: 'map', map: 'Normal' } },
        { outputKey: 'ORM', source: { kind: 'packed', recipeIndex: 0 } },
      ],
    ruleSeverity: {
      resolution: 'error',
      powerOfTwo: 'error',
      documentFormat: 'error',
      assetNaming: 'error',
      layerNaming: 'error',
      requiredMaps: 'error',
      outputAlpha: 'error',
      documentAlphaChannels: 'error',
    },
  }
}

export function listBuiltinProfiles(): Profile[] {
  return [createProfile('UE5_Default'), createProfile('Unity_URP')]
}

export function getBuiltinProfile(id: string): Profile | undefined {
  return listBuiltinProfiles().find((profile) => profile.id === id)
}

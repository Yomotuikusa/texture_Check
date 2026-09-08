import { coversDocument } from '../../AssetModel/textureSet.ts'
import type { Rule } from '../types.ts'

export const outputAlphaRule: Rule = ({ snapshot, textureSet, profile }) => {
  const issues = []
  for (const output of profile.outputs) {
    const policy = profile.alphaPolicy[output.outputKey]
    if (policy === undefined || policy === 'allowed') continue

    let alphaPresent: boolean
    let reason: string
    if (output.source.kind === 'packed') {
      const recipe = profile.packing[output.source.recipeIndex]
      if (recipe === undefined) continue
      alphaPresent = recipe.a !== null
      reason = alphaPresent
        ? 'パッキング定義の A が設定されています。'
        : 'パッキング定義の A が未設定です。'
    } else {
      const group = textureSet.resolved[output.source.map]
      if (group === undefined) continue
      alphaPresent = !coversDocument(group, snapshot)
      reason = alphaPresent
        ? '対応グループがドキュメントを覆っていないためアルファが乗ります。'
        : '対応グループがドキュメントを覆っているためアルファは乗りません。'
    }

    const violation = policy === 'forbidden' ? alphaPresent : !alphaPresent
    if (!violation) continue
    const required = policy === 'required'
    issues.push({
      id: `outputAlpha:${output.outputKey}`,
      ruleId: 'outputAlpha' as const,
      severity: required ? 'error' as const : 'warning' as const,
      title: required
        ? `${output.outputKey} にアルファが必要です`
        : `${output.outputKey} にアルファを含められません`,
      detail: `${output.outputKey} のアルファ規則は ${policy} です。${reason}`,
      target: output.outputKey,
      blocksExport: false,
      fixes: [{
        kind: 'manual' as const,
        label: 'アルファ設定を確認',
        instruction: required
          ? 'アルファを出力できるレイヤーまたはパッキング定義を設定してください。'
          : 'アルファが出力されないようレイヤー範囲またはパッキング定義を確認してください。',
      }],
    })
  }
  return issues
}

export const documentAlphaChannelsRule: Rule = ({ snapshot }) => {
  if (snapshot.alphaChannelNames.length === 0) return []
  return [{
    id: 'documentAlphaChannels:-',
    ruleId: 'documentAlphaChannels',
    severity: 'warning',
    title: 'ドキュメントにアルファチャンネルがあります',
    detail: `${snapshot.alphaChannelNames.length} 個の追加チャンネルが書き出しに影響する可能性があります。`,
    target: null,
    blocksExport: false,
    fixes: snapshot.alphaChannelNames.map((channelName) => ({
      kind: 'deleteAlphaChannel' as const,
      label: `${channelName} を削除`,
      channelName,
    })),
  }]
}

export interface ManifestProblem { field: string; message: string }

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function problem(field: string, message: string): ManifestProblem {
  return { field, message }
}

/** manifest.json の UXP パネルとして必要な最小構成を検証する。 */
export function checkManifest(manifest: unknown): ManifestProblem[] {
  if (!record(manifest)) return [problem('manifest', 'manifest must be an object')]
  const problems: ManifestProblem[] = []
  if (manifest.manifestVersion !== 5) {
    problems.push(problem('manifestVersion', 'must be 5'))
  }
  if (typeof manifest.id !== 'string' || manifest.id.length === 0) {
    problems.push(problem('id', 'must be a non-empty string'))
  }
  if (manifest.main !== 'index.html') {
    problems.push(problem('main', "must be 'index.html'"))
  }

  if (!Array.isArray(manifest.host) || manifest.host.length === 0) {
    problems.push(problem('host', 'must contain at least one host'))
  } else {
    const host = manifest.host[0]
    if (!record(host) || host.app !== 'PS') {
      problems.push(problem('host[0].app', "must be 'PS'"))
    }
    if (!record(host) || typeof host.minVersion !== 'string' || host.minVersion.length === 0) {
      problems.push(problem('host[0].minVersion', 'must be present'))
    }
  }

  if (!Array.isArray(manifest.entrypoints)) {
    problems.push(problem('entrypoints', 'must be an array'))
  } else {
    const panelIndex = manifest.entrypoints.findIndex((entry) => record(entry) && entry.type === 'panel')
    const panel = panelIndex < 0 ? undefined : manifest.entrypoints[panelIndex]
    if (!record(panel)) {
      problems.push(problem('entrypoints', "must contain a panel entrypoint"))
    } else if (typeof panel.id !== 'string' || panel.id.length === 0) {
      problems.push(problem(`entrypoints[${panelIndex}].id`, 'must be present'))
    }
  }

  const permissions = record(manifest.requiredPermissions) ? manifest.requiredPermissions : null
  const fileSystemPermission = permissions?.localFileSystem
  if (fileSystemPermission !== 'plugin'
    && fileSystemPermission !== 'request'
    && fileSystemPermission !== 'fullAccess') {
    problems.push(problem('requiredPermissions.localFileSystem', 'must be plugin, request, or fullAccess'))
  }
  return problems
}

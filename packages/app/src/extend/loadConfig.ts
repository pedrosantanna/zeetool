// Dev-server side: imports zee.config.ts through Vite (so TypeScript and workspace imports work),
// validates it and turns every failure into data. Imported by the workspace plugin only.
import fs from 'node:fs'
import type { ViteDevServer } from 'vite'
import { validateZeeConfig, type ZeeConfig } from '@zee-tool/engine'

export interface ConfigResponse {
  config: ZeeConfig
  problems: string[]
  /** The message of the error thrown while loading the module, or null. */
  error: string | null
}

/** Drops the cached module for `file` and for the modules it imports from the same folder, so edits are picked up. */
function invalidate(server: ViteDevServer, file: string, dir: string, seen = new Set<string>()): void {
  const graph = server.environments.ssr.moduleGraph
  for (const mod of graph.getModulesByFile(file) ?? []) {
    if (seen.has(mod.id ?? '')) continue
    seen.add(mod.id ?? '')
    for (const dep of mod.importedModules) {
      if (dep.file?.startsWith(dir)) invalidate(server, dep.file, dir, seen)
    }
    graph.invalidateModule(mod)
  }
}

export async function loadConfig(server: ViteDevServer, file: string, root: string): Promise<ConfigResponse> {
  if (!fs.existsSync(file)) return { config: {}, problems: [], error: null }
  try {
    invalidate(server, file, root)
    // The mtime query gives each edit its own module id: a failed evaluation is cached under the old one.
    const { mtimeMs, size } = fs.statSync(file)
    const mod = (await server.ssrLoadModule(`${file}?t=${Math.trunc(mtimeMs)}-${size}`)) as { default?: unknown }
    return { ...validateZeeConfig(mod.default), error: null }
  } catch (err) {
    return { config: {}, problems: [], error: err instanceof Error ? err.message : String(err) }
  }
}

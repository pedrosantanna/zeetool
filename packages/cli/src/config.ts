import fs from 'node:fs'
import { pathToFileURL } from 'node:url'
import { validateZeeConfig, type ZeeConfig } from '@zee-tool/engine'

export interface LoadedConfig {
  config: ZeeConfig
  problems: string[]
  /** The message of the error thrown while loading the module, or null. */
  error: string | null
}

/** Loads `file` through a short-lived Vite server (used when Node cannot import `.ts` natively). */
export async function loadConfigViaVite(file: string): Promise<unknown> {
  const { createServer } = await import('vite')
  const server = await createServer({
    configFile: false,
    root: file.slice(0, file.lastIndexOf('/')) || '/',
    logLevel: 'silent',
    server: { middlewareMode: true, ws: false, watch: null },
    appType: 'custom',
  })
  try {
    return ((await server.ssrLoadModule(file)) as { default?: unknown }).default
  } finally {
    await server.close()
  }
}

async function importDefault(file: string): Promise<unknown> {
  try {
    // The query defeats Node's module cache, so a rewritten file is read again.
    const mod = (await import(`${pathToFileURL(file).href}?t=${Date.now()}`)) as { default?: unknown }
    return mod.default
  } catch (err) {
    if ((err as { code?: string }).code === 'ERR_UNKNOWN_FILE_EXTENSION') return loadConfigViaVite(file)
    throw err
  }
}

/**
 * Reads and validates `zee.config.ts`. A missing file is an empty config; a module that cannot be
 * loaded yields `error` (never throws), so callers keep their defaults.
 */
export async function loadZeeConfig(file: string): Promise<LoadedConfig> {
  if (!fs.existsSync(file)) return { config: {}, problems: [], error: null }
  let exported: unknown
  try {
    exported = await importDefault(file)
  } catch (err) {
    return { config: {}, problems: [], error: err instanceof Error ? err.message : String(err) }
  }
  return { ...validateZeeConfig(exported), error: null }
}

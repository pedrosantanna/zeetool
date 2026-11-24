import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'
import { workspacePlugin } from '@zee-tool/app/vite'
import fs from 'node:fs'
import type { WorkspacePaths } from '@zee-tool/engine'
import { resolveWorkspace } from '../workspace/paths.js'

export interface DevOptions {
  cwd: string
  workspace?: string
  port?: number
  open?: boolean
}

/** zee/app/ (ejected, with its own vite.config.ts) when it exists, else the packaged app. */
export function resolveAppRoot(ws: WorkspacePaths): { root: string; ejected: boolean } {
  const ejectedRoot = path.join(ws.root, 'app')
  if (fs.existsSync(path.join(ejectedRoot, 'vite.config.ts'))) return { root: ejectedRoot, ejected: true }
  return { root: path.dirname(fileURLToPath(import.meta.resolve('@zee-tool/app/package.json'))), ejected: false }
}

export async function runDev(opts: DevOptions): Promise<{ url: string; close(): Promise<void> }> {
  const { cwd, workspace, port = 3002, open = false } = opts
  const ws = resolveWorkspace(cwd, workspace)
  const { root, ejected } = resolveAppRoot(ws)
  if (ejected) console.log(`Using ejected app at ${root}`)
  process.env.ZEE_WORKSPACE = ws.root
  const server = await createServer({
    root,
    configFile: path.join(root, 'vite.config.ts'),
    // The ejected config adds the workspace plugin itself.
    plugins: ejected ? [] : [workspacePlugin(ws)],
    server: { port, strictPort: false, open },
  })
  await server.listen()
  return { url: server.resolvedUrls!.local[0]!, close: () => server.close() }
}

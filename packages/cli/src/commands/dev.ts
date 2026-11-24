import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'
import { workspacePlugin } from '@zee-tool/app/vite'
import { resolveWorkspace } from '../workspace/paths.js'

export interface DevOptions {
  cwd: string
  workspace?: string
  port?: number
  open?: boolean
}

export async function runDev(opts: DevOptions): Promise<{ url: string; close(): Promise<void> }> {
  const { cwd, workspace, port = 3002, open = false } = opts
  const ws = resolveWorkspace(cwd, workspace)
  const root = path.dirname(fileURLToPath(import.meta.resolve('@zee-tool/app/package.json')))
  const server = await createServer({
    root,
    configFile: path.join(root, 'vite.config.ts'),
    plugins: [workspacePlugin(ws)],
    server: { port, strictPort: false, open },
  })
  await server.listen()
  return { url: server.resolvedUrls!.local[0]!, close: () => server.close() }
}

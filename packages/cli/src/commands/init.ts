import fs from 'node:fs/promises'
import path from 'node:path'
import type { WorkspacePaths } from '@zee-tool/engine'
import { runEject } from './eject.js'
import { resolveWorkspace } from '../workspace/paths.js'

export interface InitOptions {
  cwd: string
  eject?: boolean
  force?: boolean
}

export async function runInit(opts: InitOptions): Promise<WorkspacePaths> {
  const target = path.join(opts.cwd, 'zee')
  const exists = await fs.stat(target).then(() => true, () => false)
  if (exists && !opts.force) {
    throw new Error(`zee/ already exists at ${target}. Use --force to overwrite.`)
  }
  const template = new URL('../../template/', import.meta.url)
  await fs.cp(template, target, { recursive: true })
  const ws = resolveWorkspace(opts.cwd)
  if (opts.eject) await runEject({ cwd: opts.cwd, workspace: ws.root, force: opts.force })
  return ws
}

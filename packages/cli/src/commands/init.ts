import fs from 'node:fs/promises'
import path from 'node:path'
import type { WorkspacePaths } from '@zee-tool/engine'
import { resolveWorkspace } from '../workspace/paths.js'

export interface InitOptions {
  cwd: string
  eject?: boolean // Phase 5
  force?: boolean
}

export async function runInit(opts: InitOptions): Promise<WorkspacePaths> {
  const target = path.join(opts.cwd, 'zee')
  const exists = await fs.stat(target).then(() => true, () => false)
  if (exists && !opts.force) {
    throw new Error(`zee/ already exists at ${target}. Use --force to overwrite.`)
  }
  // Phase 5: opts.eject copies the app source into the workspace.
  const template = new URL('../../template/', import.meta.url)
  await fs.cp(template, target, { recursive: true })
  return resolveWorkspace(opts.cwd)
}

import fs from 'node:fs'
import path from 'node:path'
import { parseObjectFile } from '@zee-tool/engine'
import type { WorkspacePaths } from '@zee-tool/engine'
import { buildIndex, resolveWorkspace } from '../workspace/paths.js'

export interface ValidateOptions {
  cwd: string
  /** Workspace folder path or an already resolved workspace. */
  workspace?: string | WorkspacePaths
}

export interface ValidateProblem {
  path: string
  message: string
}

export interface ValidateResult {
  ok: boolean
  problems: ValidateProblem[]
  /** Number of object files found. */
  objects: number
}

/** Phase 0 stub: parses every object file and checks that referenced GLB files exist. */
export async function runValidate(opts: ValidateOptions): Promise<ValidateResult> {
  const ws =
    opts.workspace !== undefined && typeof opts.workspace !== 'string'
      ? opts.workspace
      : resolveWorkspace(opts.cwd, opts.workspace)
  const index = await buildIndex(ws)
  const problems: ValidateProblem[] = []
  for (const entry of index.objects) {
    if (entry.error !== null) {
      problems.push({ path: entry.path, message: entry.error })
      continue
    }
    const file = path.join(ws.root, entry.path)
    const parsed = parseObjectFile(JSON.parse(fs.readFileSync(file, 'utf8')), entry.path)
    if (parsed.mesh.kind === 'glb' && !fs.existsSync(path.resolve(path.dirname(file), parsed.mesh.src))) {
      problems.push({ path: entry.path, message: `missing file: ${parsed.mesh.src}` })
    }
  }
  return { ok: problems.length === 0, problems, objects: index.objects.length }
}

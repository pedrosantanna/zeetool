import fs from 'node:fs'
import path from 'node:path'
import { isModuleMaterial, parseObjectFile, parseSceneFile } from '@zee-tool/engine'
import type { WorkspacePaths } from '@zee-tool/engine'
import {
  DEFAULT_MAX_TEXTURE,
  DEFAULT_MAX_TRIANGLES,
  countBuiltTriangles,
  countModelTriangles,
  hasModuleImports,
  imageSize,
  isTextureParam,
  readGlbStats,
} from '../budgets.js'
import { loadZeeConfig } from '../config.js'
import { buildIndex, resolveWorkspace } from '../workspace/paths.js'

export interface ValidateOptions {
  cwd: string
  /** Workspace folder path or an already resolved workspace. */
  workspace?: string | WorkspacePaths
  /** Triangle budget per object (default: `budgets.maxTriangles` of zee.config.ts, else 500000). */
  maxTris?: number
  /** Maximum texture side in pixels (default: `budgets.maxTexture` of zee.config.ts, else 4096). */
  maxTexture?: number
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
  /** Number of scene files found. */
  scenes: number
}

/** Parses every object and scene file; checks referenced GLB files and scene instance objects exist. */
export async function runValidate(opts: ValidateOptions): Promise<ValidateResult> {
  const ws =
    opts.workspace !== undefined && typeof opts.workspace !== 'string'
      ? opts.workspace
      : resolveWorkspace(opts.cwd, opts.workspace)
  const index = await buildIndex(ws)
  const problems: ValidateProblem[] = []
  // Budgets: flags, then zee.config.ts, then the defaults. A broken config is a problem, not a crash.
  const loaded = await loadZeeConfig(ws.config)
  const configName = path.basename(ws.config)
  if (loaded.error !== null) problems.push({ path: configName, message: `${configName}: ${loaded.error}` })
  for (const p of loaded.problems) problems.push({ path: configName, message: `${configName}: ${p}` })
  const maxTris = opts.maxTris ?? loaded.config.budgets?.maxTriangles ?? DEFAULT_MAX_TRIANGLES
  const maxTexture = opts.maxTexture ?? loaded.config.budgets?.maxTexture ?? DEFAULT_MAX_TEXTURE
  for (const entry of index.objects) {
    if (entry.error !== null) {
      problems.push({ path: entry.path, message: entry.error })
      continue
    }
    const file = path.join(ws.root, entry.path)
    const parsed = parseObjectFile(JSON.parse(fs.readFileSync(file, 'utf8')), entry.path)
    const dir = path.dirname(file)
    const addProblem = (message: string) => problems.push({ path: entry.path, message })
    const checkSize = (label: string, size: { width: number; height: number } | null) => {
      if (size && (size.width > maxTexture || size.height > maxTexture)) {
        addProblem(`texture ${label} is ${size.width}\u00d7${size.height} (max ${maxTexture})`)
      }
    }
    try {
      let triangles = 0
      if (parsed.mesh.kind === 'glb') {
        const glb = path.resolve(dir, parsed.mesh.src)
        if (!fs.existsSync(glb)) addProblem(`missing file: ${parsed.mesh.src}`)
        else {
          const stats = await readGlbStats(glb)
          triangles = stats.triangles
          for (const image of stats.images) checkSize(`${parsed.mesh.src}#${image.name}`, image.size)
        }
      } else if (parsed.mesh.kind === 'model') {
        const mod = path.resolve(dir, parsed.mesh.module)
        if (!fs.existsSync(mod)) addProblem(`module ${parsed.mesh.module} not found`)
        else {
          const source = fs.readFileSync(mod, 'utf8')
          if (hasModuleImports(source)) addProblem(`module ${parsed.mesh.module} must not import other modules`)
          else triangles = await countModelTriangles(source, parsed.mesh.module, parsed.mesh.params)
        }
      } else {
        triangles = await countBuiltTriangles(parsed.mesh)
      }
      if (triangles > maxTris) addProblem(`over budget: ${triangles} triangles (max ${maxTris})`)
    } catch (err) {
      addProblem(`cannot read mesh: ${err instanceof Error ? err.message : String(err)}`)
    }
    for (const material of parsed.materials) {
      if (isModuleMaterial(material)) {
        const mod = path.resolve(dir, material.module)
        if (!fs.existsSync(mod)) addProblem(`module ${material.module} not found`)
        else if (hasModuleImports(fs.readFileSync(mod, 'utf8'))) {
          addProblem(`module ${material.module} must not import other modules`)
        }
      }
      for (const value of Object.values(material.params ?? {})) {
        if (!isTextureParam(value)) continue
        const tex = path.resolve(dir, value)
        if (!fs.existsSync(tex)) addProblem(`missing file: ${value}`)
        else checkSize(value, imageSize(fs.readFileSync(tex)))
      }
    }
  }
  for (const entry of index.scenes) {
    if (entry.error !== null) {
      problems.push({ path: entry.path, message: entry.error })
      continue
    }
    const file = path.join(ws.root, entry.path)
    const parsed = parseSceneFile(JSON.parse(fs.readFileSync(file, 'utf8')), entry.path)
    for (const instance of parsed.instances) {
      if (!fs.existsSync(path.resolve(path.dirname(file), instance.object))) {
        problems.push({ path: entry.path, message: `missing object: ${instance.object}` })
      }
    }
  }
  return { ok: problems.length === 0, problems, objects: index.objects.length, scenes: index.scenes.length }
}

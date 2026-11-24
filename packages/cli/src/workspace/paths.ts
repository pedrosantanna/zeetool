import fs from 'node:fs'
import fsp from 'node:fs/promises'
import path from 'node:path'
import { OBJECT_FILE_SUFFIX, SCENE_FILE_SUFFIX, SchemaError, parseObjectFile, parseSceneFile } from '@zee-tool/engine'
import type { ObjectIndexEntry, SceneIndexEntry, WorkspaceIndex, WorkspacePaths } from '@zee-tool/engine'

export class WorkspaceNotFoundError extends Error {
  constructor(message = 'No zee/ workspace found. Run `npx zee-tool init` first.') {
    super(message)
    this.name = 'WorkspaceNotFoundError'
  }
}

function isDir(p: string): boolean {
  try {
    return fs.statSync(p).isDirectory()
  } catch {
    return false
  }
}

function pathsFor(root: string): WorkspacePaths {
  return {
    root,
    objects: path.join(root, 'objects'),
    scenes: path.join(root, 'scenes'),
    shaders: path.join(root, 'shaders'),
    presets: path.join(root, 'presets'),
    renders: path.join(root, 'renders'),
    skills: path.join(root, 'skills'),
    config: path.join(root, 'zee.config.ts'),
  }
}

/** Explicit path, else <cwd>/zee, else walk up parents (stopping after the dir containing .git). */
export function resolveWorkspace(cwd: string, explicit?: string): WorkspacePaths {
  if (explicit !== undefined) {
    const root = path.resolve(cwd, explicit)
    if (!isDir(root)) throw new WorkspaceNotFoundError()
    return pathsFor(root)
  }
  let dir = path.resolve(cwd)
  for (;;) {
    const candidate = path.join(dir, 'zee')
    if (isDir(candidate)) return pathsFor(candidate)
    if (fs.existsSync(path.join(dir, '.git'))) break
    const parent = path.dirname(dir)
    if (parent === dir) break
    dir = parent
  }
  throw new WorkspaceNotFoundError()
}

async function walk(dir: string, suffix: string): Promise<string[]> {
  let entries: fs.Dirent[]
  try {
    entries = await fsp.readdir(dir, { withFileTypes: true })
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return []
    throw err
  }
  const files: string[] = []
  for (const e of entries) {
    const full = path.join(dir, e.name)
    if (e.isDirectory()) files.push(...(await walk(full, suffix)))
    else if (e.isFile() && e.name.endsWith(suffix)) files.push(full)
  }
  return files
}

/** Reads every *.object.json under ws.objects and *.scene.json under ws.scenes and reports id/name or the parse error. */
export async function buildIndex(ws: WorkspacePaths): Promise<WorkspaceIndex> {
  const files = await walk(ws.objects, OBJECT_FILE_SUFFIX)
  const objects: ObjectIndexEntry[] = []
  for (const file of files) {
    const rel = path.relative(ws.root, file).split(path.sep).join('/')
    try {
      const parsed = parseObjectFile(JSON.parse(await fsp.readFile(file, 'utf8')), rel)
      objects.push({ path: rel, id: parsed.id, name: parsed.name, error: null, meshKind: parsed.mesh.kind })
    } catch (err) {
      if (err instanceof SyntaxError || err instanceof SchemaError) {
        objects.push({ path: rel, id: null, name: null, error: err.message, meshKind: null })
      } else throw err
    }
  }
  const scenes: SceneIndexEntry[] = []
  for (const file of await walk(ws.scenes, SCENE_FILE_SUFFIX)) {
    const rel = path.relative(ws.root, file).split(path.sep).join('/')
    try {
      const parsed = parseSceneFile(JSON.parse(await fsp.readFile(file, 'utf8')), rel)
      scenes.push({ path: rel, id: parsed.id, name: parsed.name, error: null, instances: parsed.instances.length })
    } catch (err) {
      if (err instanceof SyntaxError || err instanceof SchemaError) {
        scenes.push({ path: rel, id: null, name: null, error: err.message, instances: 0 })
      } else throw err
    }
  }
  const byPath = (a: { path: string }, b: { path: string }): number => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0)
  objects.sort(byPath)
  scenes.sort(byPath)
  return { objects, scenes }
}

import { promises as fsp } from 'node:fs'
import path from 'node:path'
import {
  OBJECT_FILE_SUFFIX,
  SCENE_FILE_SUFFIX,
  SchemaError,
  parseObjectFile,
  parseSceneFile,
  type ObjectIndexEntry,
  type SceneIndexEntry,
  type WorkspaceIndex,
  type WorkspacePaths,
} from '@zee-tool/engine'

async function walk(dir: string, suffix: string): Promise<string[]> {
  let entries
  try {
    entries = await fsp.readdir(dir, { withFileTypes: true })
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return []
    throw err
  }
  const out: string[] = []
  for (const entry of entries) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) out.push(...(await walk(full, suffix)))
    else if (entry.name.endsWith(suffix)) out.push(full)
  }
  return out
}

/** Reads every *.object.json under ws.objects and *.scene.json under ws.scenes and reports id/name or the parse error. */
export async function buildIndex(ws: WorkspacePaths): Promise<WorkspaceIndex> {
  const objects: ObjectIndexEntry[] = []
  for (const file of await walk(ws.objects, OBJECT_FILE_SUFFIX)) {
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

import { promises as fsp } from 'node:fs'
import path from 'node:path'
import {
  OBJECT_FILE_SUFFIX,
  SchemaError,
  parseObjectFile,
  type ObjectIndexEntry,
  type WorkspaceIndex,
  type WorkspacePaths,
} from '@zee-tool/engine'

async function walk(dir: string): Promise<string[]> {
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
    if (entry.isDirectory()) out.push(...(await walk(full)))
    else if (entry.name.endsWith(OBJECT_FILE_SUFFIX)) out.push(full)
  }
  return out
}

/** Reads every *.object.json under ws.objects and reports id/name or the parse error. */
export async function buildIndex(ws: WorkspacePaths): Promise<WorkspaceIndex> {
  const objects: ObjectIndexEntry[] = []
  for (const file of await walk(ws.objects)) {
    const rel = path.relative(ws.root, file).split(path.sep).join('/')
    try {
      const parsed = parseObjectFile(JSON.parse(await fsp.readFile(file, 'utf8')), rel)
      objects.push({ path: rel, id: parsed.id, name: parsed.name, error: null })
    } catch (err) {
      if (err instanceof SyntaxError || err instanceof SchemaError) {
        objects.push({ path: rel, id: null, name: null, error: err.message })
      } else throw err
    }
  }
  objects.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0))
  return { objects }
}

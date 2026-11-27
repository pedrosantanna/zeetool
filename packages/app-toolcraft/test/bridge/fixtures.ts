// Fixture files for the bridge tests: the e2e workspace and the engine's model fixtures.
import { readdirSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import { STYLE_CATALOG, parseObjectFile, parseSceneFile, type ObjectFile, type SceneFile } from '@zee-tool/engine'

const here = (rel: string) => fileURLToPath(new URL(rel, import.meta.url))
const WORKSPACE = here('../../../app/e2e/fixtures/workspace')
const ENGINE_MODELS = here('../../../engine/test/fixtures/models')

function load<T>(dir: string, suffix: string, parse: (json: unknown, path: string) => T): { name: string; file: T }[] {
  return readdirSync(dir)
    .filter((f) => f.endsWith(suffix))
    .sort()
    .map((f) => ({ name: f, file: parse(JSON.parse(readFileSync(join(dir, f), 'utf8')), f) }))
}

export const objects: { name: string; file: ObjectFile }[] = [
  ...load(join(WORKSPACE, 'objects'), '.object.json', parseObjectFile),
  ...load(ENGINE_MODELS, '.object.json', parseObjectFile),
]
export const scenes: { name: string; file: SceneFile }[] = load(join(WORKSPACE, 'scenes'), '.scene.json', parseSceneFile)
export const catalog = STYLE_CATALOG
export const objectDoc = (file: ObjectFile) => ({ kind: 'object', path: `objects/${file.id}.object.json`, file }) as const
export const sceneDoc = (file: SceneFile) => ({ kind: 'scene', path: `scenes/${file.id}.scene.json`, file }) as const

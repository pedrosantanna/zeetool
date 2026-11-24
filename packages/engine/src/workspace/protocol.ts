/** One object file found under zee/objects. `error` is set (and id/name null) when the file is invalid. */
export interface ObjectIndexEntry {
  /** POSIX path relative to the workspace root, e.g. 'objects/hero.object.json' */
  path: string
  id: string | null
  name: string | null
  error: string | null
  /** The mesh source kind of the object; null when the file is invalid. */
  meshKind: 'primitive' | 'glb' | 'procedural' | 'character' | 'model' | null
}

/** One scene file found under zee/scenes. `error` is set (and id/name null, instances 0) when the file is invalid. */
export interface SceneIndexEntry {
  /** POSIX path relative to the workspace root, e.g. 'scenes/hero-shot.scene.json' */
  path: string
  id: string | null
  name: string | null
  error: string | null
  /** Number of instances in the scene; 0 when the file is invalid. */
  instances: number
}

/** Snapshot of everything the workspace contains; served at GET /__zee/index. */
export interface WorkspaceIndex {
  objects: ObjectIndexEntry[]
  scenes: SceneIndexEntry[]
}

/** Change notification pushed from the dev server to the app. */
export type WorkspaceEvent =
  | { type: 'object-changed'; path: string }
  | { type: 'object-removed'; path: string }
  | { type: 'scene-changed'; path: string }
  | { type: 'scene-removed'; path: string }
  /** A `*.model.js` module was added, changed or removed; path is relative to the workspace root. Objects built from it reload. */
  | { type: 'model-changed'; path: string }
  | { type: 'index-changed' }

/** HTTP prefix of the dev server API: GET /__zee/index, GET|PUT /__zee/file/<path>, GET /__zee/asset/<path>. */
export const ZEE_HTTP_PREFIX = '/__zee'

/** Vite HMR custom event name; payload is a WorkspaceEvent. */
export const ZEE_HMR_EVENT = 'zee:workspace'

/** Absolute paths of the zee/ workspace folders and config file. */
export interface WorkspacePaths {
  /** absolute path of the zee/ folder */
  root: string
  objects: string
  scenes: string
  shaders: string
  presets: string
  renders: string
  skills: string
  config: string
}
